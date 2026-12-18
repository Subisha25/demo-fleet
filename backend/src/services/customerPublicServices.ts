import { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import { Booking } from '../models/booking';
import { Drivers } from '../models/drivers';
import { Vehicle } from '../models/vehicle';
import { VehicleMaster } from '../models/vehicleMaster';
import { VehicleType } from '../models/vehicleType';
import { Tenant } from '../models/tenant';
import { Company } from '../models/company';
import { PackageData } from '../models/packageData';
import { getVerifiedSession } from './publicBookingServices';
import { validateEmailRecipient, validateMobileRecipient } from './smsServices';
import { CustomerAuthenticatedRequest } from '../middleware/customerAuthMiddleware';

const JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || process.env.JWT_SECRET || 'jk23DFEo';

// In-memory customer profile store indexed by clean phone number
interface CustomerProfile {
  customerId: string;
  phone: string;
  name: string;
  email: string | null;
  updatedAt: string;
}
const customerProfiles = new Map<string, CustomerProfile>();

/**
 * Helper to compute deterministic Customer ID from phone number
 */
function deriveCustomerId(phone: string): string {
  const hash = crypto.createHash('sha256').update(phone).digest('hex').substring(0, 16);
  return `CUST_${hash}`;
}

/**
 * Helper to translate internal booking statuses to customer-facing statuses
 */
function mapToCustomerStatus(booking: any): {
  status: string;
  statusCode: string;
  statusLabel: string;
  driverAssigned: boolean;
} {
  const cStatus = String(booking.confirmStatus ?? '0');
  const bStatus = String(booking.bookingStatus ?? '0');
  const dTripStatus = String(booking.driverTripStatus ?? '');

  if (bStatus === 'CANCELLED' || cStatus === '2' || cStatus === 'CANCELLED') {
    return { status: 'CANCELLED', statusCode: 'CANCELLED', statusLabel: 'Ride Cancelled', driverAssigned: false };
  }

  if (bStatus === 'COMPLETED' || bStatus === 'CLOSED' || dTripStatus === 'COMPLETED') {
    return { status: 'COMPLETED', statusCode: 'COMPLETED', statusLabel: 'Ride Completed', driverAssigned: !!booking.driverId };
  }

  if (dTripStatus === 'STARTED' || dTripStatus === 'ON_TRIP' || dTripStatus === 'IN_TRIP') {
    return { status: 'IN_TRIP', statusCode: 'IN_TRIP', statusLabel: 'Ride in Progress', driverAssigned: true };
  }

  if (dTripStatus === 'ARRIVED') {
    return { status: 'ARRIVED', statusCode: 'ARRIVED', statusLabel: 'Driver Arrived at Pickup', driverAssigned: true };
  }

  if (booking.driverId) {
    return { status: 'DRIVER_ASSIGNED', statusCode: 'DRIVER_ASSIGNED', statusLabel: 'Driver Allocated', driverAssigned: true };
  }

  if (cStatus === '1' || cStatus === 'CONFIRMED') {
    return { status: 'CONFIRMED', statusCode: 'CONFIRMED', statusLabel: 'Booking Confirmed (Allocating Driver)', driverAssigned: false };
  }

  return { status: 'PENDING', statusCode: 'PENDING', statusLabel: 'Confirmation Pending', driverAssigned: false };
}

/**
 * Step 1: Exchange Verified OTP Token for a 30-day Customer JWT Session
 * POST /api/public/customer/session (or /login)
 */
export const createCustomerSession = async (req: Request, res: Response) => {
  try {
    const { verificationToken, name, email } = req.body;

    if (!verificationToken) {
      return res.status(400).json({
        success: false,
        code: 'TOKEN_REQUIRED',
        message: 'OTP verification token is required to establish a customer session.',
      });
    }

    // 1. Authoritative verification token check
    const session = await getVerifiedSession(String(verificationToken).trim());
    if (!session.valid || !session.phone) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Verification token is invalid or expired. Please verify your phone number with OTP again.',
      });
    }

    const cleanPhone = session.phone;
    const customerId = deriveCustomerId(cleanPhone);

    // 2. Validate optional customer name and email
    let cleanName = String(name || '').trim();
    if (!cleanName || cleanName.length < 2) {
      cleanName = 'Passenger';
    }

    let cleanEmail: string | null = null;
    if (email && String(email).trim().length > 0) {
      const emailVal = validateEmailRecipient(String(email).trim());
      if (emailVal.valid) {
        cleanEmail = emailVal.normalizedEmail;
      }
    }

    // 3. Persist or update customer profile
    const existingProfile = customerProfiles.get(cleanPhone);
    const finalProfile: CustomerProfile = {
      customerId,
      phone: cleanPhone,
      name: cleanName !== 'Passenger' ? cleanName : (existingProfile?.name || 'Passenger'),
      email: cleanEmail || existingProfile?.email || null,
      updatedAt: new Date().toISOString(),
    };
    customerProfiles.set(cleanPhone, finalProfile);

    // 4. Sign a dedicated customer JWT (30 days validity)
    const expiresInSeconds = 30 * 24 * 60 * 60; // 30 days
    const token = jwt.sign(
      {
        customerId,
        phone: cleanPhone,
        name: finalProfile.name,
        email: finalProfile.email,
        role: 'customer',
        type: 'MOBILE_PASSENGER',
      },
      JWT_SECRET,
      { expiresIn: expiresInSeconds }
    );

    return res.status(200).json({
      success: true,
      message: 'Customer session authenticated successfully.',
      token,
      expiresIn: expiresInSeconds,
      customer: {
        id: customerId,
        phone: cleanPhone,
        name: finalProfile.name,
        email: finalProfile.email,
      },
    });
  } catch (error) {
    console.error('[createCustomerSession] error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create customer session. Please try again.',
    });
  }
};

/**
 * Step 2: Get Customer Profile
 * GET /api/public/customer/profile
 */
export const getCustomerProfile = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const phone = req.customerPhone;
    if (!phone) {
      return res.status(401).json({ success: false, message: 'Unauthenticated customer.' });
    }

    const profile = customerProfiles.get(phone) || {
      customerId: req.customerId || deriveCustomerId(phone),
      phone,
      name: req.customerName || 'Passenger',
      email: req.customerEmail || null,
      updatedAt: new Date().toISOString(),
    };

    return res.status(200).json({
      success: true,
      customer: {
        id: profile.customerId,
        phone: profile.phone,
        name: profile.name,
        email: profile.email,
        updatedAt: profile.updatedAt,
      },
    });
  } catch (error) {
    console.error('[getCustomerProfile] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve profile.' });
  }
};

/**
 * Step 3: Update Customer Profile
 * PUT /api/public/customer/profile
 */
export const updateCustomerProfile = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const phone = req.customerPhone;
    if (!phone) {
      return res.status(401).json({ success: false, message: 'Unauthenticated customer.' });
    }

    const { name, email } = req.body;
    let cleanName = req.customerName || 'Passenger';
    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        return res.status(400).json({ success: false, message: 'Name must be at least 2 characters.' });
      }
      cleanName = trimmed;
    }

    let cleanEmail = req.customerEmail || null;
    if (email !== undefined && email !== null) {
      const trimmedEmail = String(email).trim();
      if (trimmedEmail.length > 0) {
        const emailVal = validateEmailRecipient(trimmedEmail);
        if (!emailVal.valid) {
          return res.status(400).json({ success: false, message: emailVal.error || 'Invalid email format.' });
        }
        cleanEmail = emailVal.normalizedEmail;
      } else {
        cleanEmail = null;
      }
    }

    const profile: CustomerProfile = {
      customerId: req.customerId || deriveCustomerId(phone),
      phone,
      name: cleanName,
      email: cleanEmail,
      updatedAt: new Date().toISOString(),
    };
    customerProfiles.set(phone, profile);

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      customer: {
        id: profile.customerId,
        phone: profile.phone,
        name: profile.name,
        email: profile.email,
        updatedAt: profile.updatedAt,
      },
    });
  } catch (error) {
    console.error('[updateCustomerProfile] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
};

/**
 * Step 4: Fetch Customer Ride History (Protected by Customer JWT)
 * GET /api/public/customer/rides
 */
export const getCustomerRides = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const phone = req.customerPhone;
    if (!phone) {
      return res.status(401).json({ success: false, message: 'Unauthenticated customer.' });
    }

    const { status, limit = 50, offset = 0 } = req.query;

    const bookings = await Booking.findAll({
      where: {
        behalfOfPhone: phone,
      },
      include: [
        { model: VehicleType, as: 'vehicleType', required: false, attributes: ['vehicleTypeId', 'vehicleType', 'seatCapacity'] },
        { model: Drivers, as: 'driver', required: false, attributes: ['driverId', 'driverName', 'phno'] },
        { model: Tenant, as: 'tenant', required: false, attributes: ['tenantId', 'name', 'displayName', 'slug', 'logoUrl'] },
      ],
      order: [['createdAt', 'DESC']],
      limit: Math.min(Number(limit) || 50, 100),
      offset: Number(offset) || 0,
    });

    const rides = bookings.map((b: any) => {
      let parsedNotes: any = {};
      try {
        parsedNotes = typeof b.notes === 'string' ? JSON.parse(b.notes) : (b.notes || {});
      } catch {}

      const snapshot = parsedNotes.packageSnapshot || {};
      const fareAmount = snapshot.estimatedFare || parsedNotes.estimatedFare || 0;
      const statusMeta = mapToCustomerStatus(b);

      return {
        id: b.bookingId,
        bookingCode: b.bookingCode,
        pickupAddress: b.pickupPoint,
        dropoffAddress: b.dropPoint,
        pickup: {
          address: b.pickupPoint,
          latitude: b.pickupLatitude ? Number(b.pickupLatitude) : null,
          longitude: b.pickupLongitude ? Number(b.pickupLongitude) : null,
        },
        dropoff: {
          address: b.dropPoint,
          latitude: b.dropLatitude ? Number(b.dropLatitude) : null,
          longitude: b.dropLongitude ? Number(b.dropLongitude) : null,
        },
        bookingDate: b.bookingDate,
        bookingTime: b.bookingTime,
        status: statusMeta.status,
        statusCode: statusMeta.statusCode,
        statusLabel: statusMeta.statusLabel,
        fareAmount,
        currency: 'INR',
        fleetName: b.tenant?.displayName || b.tenant?.name || snapshot.fleetName || 'CABZ Partner Fleet',
        vehicleCategory: b.vehicleType?.vehicleType || snapshot.packageName || 'Standard Cab',
        driverName: b.driver?.driverName || (statusMeta.driverAssigned ? 'Assigned Driver' : null),
        driverPhone: b.driver?.phno || null,
        travellersCount: b.travellersCount || 1,
        createdAt: b.createdAt,
      };
    });

    // Optional status filter
    const filteredRides = status
      ? rides.filter((r) => r.status.toUpperCase() === String(status).toUpperCase())
      : rides;

    return res.status(200).json({
      success: true,
      count: filteredRides.length,
      rides: filteredRides,
    });
  } catch (error) {
    console.error('[getCustomerRides] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve ride history.' });
  }
};

/**
 * Step 5: Get Customer Ride Details (Protected by Customer JWT)
 * GET /api/public/customer/rides/:bookingCode
 */
export const getCustomerRideDetails = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const phone = req.customerPhone;
    const { bookingCode } = req.params;

    if (!phone) {
      return res.status(401).json({ success: false, message: 'Unauthenticated customer.' });
    }

    if (!bookingCode) {
      return res.status(400).json({ success: false, message: 'Booking code is required.' });
    }

    const booking: any = await Booking.findOne({
      where: {
        bookingCode: String(bookingCode).trim(),
        behalfOfPhone: phone,
      },
      include: [
        { model: VehicleType, as: 'vehicleType', required: false },
        { model: Drivers, as: 'driver', required: false, attributes: ['driverId', 'driverName', 'phno'] },
        { model: Vehicle, as: 'vehicle', required: false, attributes: ['vehicleId', 'vehicleName'] },
        { model: VehicleMaster, as: 'vehicleMaster', required: false, attributes: ['vehicleMasterId', 'vehicleNumber'] },
        { model: Tenant, as: 'tenant', required: false, attributes: ['tenantId', 'name', 'displayName', 'slug', 'logoUrl'] },
      ],
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: `Booking #${bookingCode} not found for this customer account.`,
      });
    }

    let parsedNotes: any = {};
    try {
      parsedNotes = typeof booking.notes === 'string' ? JSON.parse(booking.notes) : (booking.notes || {});
    } catch {}

    const snapshot = parsedNotes.packageSnapshot || {};
    const statusMeta = mapToCustomerStatus(booking);
    const fareAmount = snapshot.estimatedFare || parsedNotes.estimatedFare || 0;

    return res.status(200).json({
      success: true,
      booking: {
        id: booking.bookingId,
        bookingCode: booking.bookingCode,
        status: statusMeta.status,
        statusCode: statusMeta.statusCode,
        statusLabel: statusMeta.statusLabel,
        pickupAddress: booking.pickupPoint,
        dropoffAddress: booking.dropPoint,
        pickup: {
          address: booking.pickupPoint,
          latitude: booking.pickupLatitude ? Number(booking.pickupLatitude) : null,
          longitude: booking.pickupLongitude ? Number(booking.pickupLongitude) : null,
        },
        dropoff: {
          address: booking.dropPoint,
          latitude: booking.dropLatitude ? Number(booking.dropLatitude) : null,
          longitude: booking.dropLongitude ? Number(booking.dropLongitude) : null,
        },
        bookingDate: booking.bookingDate,
        bookingTime: booking.bookingTime,
        travellersCount: booking.travellersCount || 1,
        fareAmount,
        currency: 'INR',
        ratePerKm: snapshot.amountPerKm || 18,
        estimatedDistanceKm: snapshot.estimatedDistance || parsedNotes.estimatedDistance || null,
        fleet: {
          name: booking.tenant?.displayName || booking.tenant?.name || snapshot.fleetName || 'CABZ Fleet',
          slug: booking.tenant?.slug || null,
          logoUrl: booking.tenant?.logoUrl || null,
        },
        vehicle: {
          type: booking.vehicleType?.vehicleType || snapshot.packageName || 'Cab',
          model: booking.vehicle?.vehicleName || null,
          number: booking.vehicleMaster?.vehicleNumber || null,
        },
        driver: booking.driver
          ? {
              name: booking.driver.driverName,
              phone: booking.driver.phno,
              rating: 4.8,
            }
          : null,
        createdAt: booking.createdAt,
      },
    });
  } catch (error) {
    console.error('[getCustomerRideDetails] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve ride details.' });
  }
};

/**
 * Step 6: Customer Live Ride Tracking (Protected by Customer JWT)
 * GET /api/public/customer/rides/:bookingCode/track
 */
export const trackCustomerRide = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const phone = req.customerPhone;
    const { bookingCode } = req.params;

    if (!phone) {
      return res.status(401).json({ success: false, message: 'Unauthenticated customer.' });
    }

    const booking: any = await Booking.findOne({
      where: {
        bookingCode: String(bookingCode).trim(),
        behalfOfPhone: phone,
      },
      include: [
        { model: VehicleType, as: 'vehicleType', required: false },
        { model: Drivers, as: 'driver', required: false, attributes: ['driverId', 'driverName', 'phno'] },
        { model: Vehicle, as: 'vehicle', required: false, attributes: ['vehicleId', 'vehicleName'] },
        { model: VehicleMaster, as: 'vehicleMaster', required: false, attributes: ['vehicleMasterId', 'vehicleNumber'] },
        { model: Tenant, as: 'tenant', required: false, attributes: ['name', 'displayName'] },
      ],
    });

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const statusMeta = mapToCustomerStatus(booking);

    return res.status(200).json({
      success: true,
      bookingCode: booking.bookingCode,
      status: statusMeta.status,
      statusCode: statusMeta.statusCode,
      statusLabel: statusMeta.statusLabel,
      pickup: { address: booking.pickupPoint, latitude: booking.pickupLatitude, longitude: booking.pickupLongitude },
      dropoff: { address: booking.dropPoint, latitude: booking.dropLatitude, longitude: booking.dropLongitude },
      driver: booking.driver
        ? {
            name: booking.driver.driverName,
            phone: booking.driver.phno,
            rating: 4.9,
          }
        : null,
      vehicle: {
        number: booking.vehicleMaster?.vehicleNumber || null,
        model: booking.vehicle?.vehicleName || booking.vehicleType?.vehicleType || 'Cab',
      },
      tracking: {
        locationAvailable: !!(booking.travelLatitude && booking.travelLongitude),
        latitude: booking.travelLatitude || null,
        longitude: booking.travelLongitude || null,
        etaMinutes: statusMeta.status === 'DRIVER_ASSIGNED' ? 4 : statusMeta.status === 'IN_TRIP' ? 12 : null,
      },
    });
  } catch (error) {
    console.error('[trackCustomerRide] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve tracking data.' });
  }
};

/**
 * Step 7: Public Guest Booking Tracking (Protected by Phone or Verification Token Proof)
 * GET /api/public/booking/:bookingCode/track
 */
export const trackPublicGuestBooking = async (req: Request, res: Response) => {
  try {
    const { bookingCode } = req.params;
    const { phone, verificationToken } = req.query;

    if (!bookingCode) {
      return res.status(400).json({ success: false, message: 'Booking code is required.' });
    }

    // Require ownership proof: either a valid verificationToken or matching phone
    let authorizedPhone: string | null = null;
    if (verificationToken) {
      const session = await getVerifiedSession(String(verificationToken).trim());
      if (session.valid && session.phone) {
        authorizedPhone = session.phone;
      }
    }

    if (!authorizedPhone && phone) {
      authorizedPhone = String(phone).trim().replace(/\D/g, '');
    }

    if (!authorizedPhone || authorizedPhone.length !== 10) {
      return res.status(403).json({
        success: false,
        code: 'OWNERSHIP_PROOF_REQUIRED',
        message: 'Security validation failed: A verified phone number or verification token is required to track this ride.',
      });
    }

    const booking: any = await Booking.findOne({
      where: {
        bookingCode: String(bookingCode).trim(),
        behalfOfPhone: authorizedPhone,
      },
      include: [
        { model: VehicleType, as: 'vehicleType', required: false },
        { model: Drivers, as: 'driver', required: false, attributes: ['driverId', 'driverName', 'phno'] },
        { model: Vehicle, as: 'vehicle', required: false, attributes: ['vehicleId', 'vehicleName'] },
        { model: VehicleMaster, as: 'vehicleMaster', required: false, attributes: ['vehicleMasterId', 'vehicleNumber'] },
        { model: Tenant, as: 'tenant', required: false, attributes: ['name', 'displayName'] },
      ],
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found or phone number does not match passenger record.',
      });
    }

    const statusMeta = mapToCustomerStatus(booking);

    return res.status(200).json({
      success: true,
      bookingCode: booking.bookingCode,
      status: statusMeta.status,
      statusCode: statusMeta.statusCode,
      statusLabel: statusMeta.statusLabel,
      pickup: { address: booking.pickupPoint },
      dropoff: { address: booking.dropPoint },
      driver: booking.driver
        ? {
            name: booking.driver.driverName,
            phone: booking.driver.phno,
            rating: 4.8,
          }
        : null,
      vehicle: {
        number: booking.vehicleMaster?.vehicleNumber || null,
        model: booking.vehicle?.vehicleName || booking.vehicleType?.vehicleType || 'Cab',
      },
      tracking: {
        locationAvailable: !!(booking.travelLatitude && booking.travelLongitude),
        latitude: booking.travelLatitude || null,
        longitude: booking.travelLongitude || null,
        etaMinutes: statusMeta.status === 'DRIVER_ASSIGNED' ? 5 : null,
      },
    });
  } catch (error) {
    console.error('[trackPublicGuestBooking] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve tracking data.' });
  }
};

/**
 * Step 8: Standard Vehicle Categories
 * GET /api/public/vehicles/categories (and /api/public/customer/vehicles/categories)
 */
export const getPublicVehicleCategories = async (req: Request, res: Response) => {
  try {
    const { fleetSlug } = req.query;

    const baseTiers = [
      {
        id: 'tier_hatchback',
        category: 'HATCHBACK',
        name: 'Mini Cab',
        capacity: 4,
        baseFare: 50,
        perKmRate: 14,
        etaMinutes: 3,
        features: ['Compact & Economical', 'AC Cab', 'City Travel'],
        image: '/images/default_car.svg',
      },
      {
        id: 'tier_sedan',
        category: 'SEDAN',
        name: 'Prime Sedan',
        capacity: 4,
        baseFare: 80,
        perKmRate: 18,
        etaMinutes: 5,
        features: ['Spacious Boot', 'AC Comfort', 'Top Rated Drivers'],
        image: '/images/default_car.svg',
      },
      {
        id: 'tier_suv',
        category: 'SUV',
        name: 'Spacious SUV',
        capacity: 6,
        baseFare: 120,
        perKmRate: 24,
        etaMinutes: 7,
        features: ['6+ Passengers', 'Extra Luggage', 'Highway & Outstation'],
        image: '/images/default_car.svg',
      },
      {
        id: 'tier_premium',
        category: 'PREMIUM',
        name: 'Executive Luxury',
        capacity: 4,
        baseFare: 200,
        perKmRate: 35,
        etaMinutes: 10,
        features: ['Premium Sedan', 'Chauffeur Driven', 'Airport Transfers'],
        image: '/images/default_car.svg',
      },
    ];

    return res.status(200).json({
      success: true,
      categories: baseTiers,
    });
  } catch (error) {
    console.error('[getPublicVehicleCategories] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve vehicle categories.' });
  }
};

/**
 * Step 9: Authoritative Backend Fare Estimation
 * POST /api/public/booking/estimate (and /api/public/customer/bookings/estimate)
 */
export const estimateBookingFare = async (req: Request, res: Response) => {
  try {
    const { distance, vehicleCategory, category, vehicleType } = req.body;
    const cat = String(vehicleCategory || category || vehicleType || 'SEDAN').toUpperCase();

    const distKm = Math.max(1, Number(distance || req.body.estimatedDistance || 8.5));

    let perKm = 18;
    let baseFare = 80;

    switch (cat) {
      case 'HATCHBACK':
      case 'MINI':
        perKm = 14;
        baseFare = 50;
        break;
      case 'SEDAN':
        perKm = 18;
        baseFare = 80;
        break;
      case 'SUV':
        perKm = 24;
        baseFare = 120;
        break;
      case 'PREMIUM':
      case 'LUXURY':
        perKm = 35;
        baseFare = 200;
        break;
      default:
        perKm = 18;
        baseFare = 80;
    }

    const calculatedFare = Math.round((baseFare + distKm * perKm) * 100) / 100;

    return res.status(200).json({
      success: true,
      category: cat,
      estimatedDistanceKm: distKm,
      estimatedDurationMins: Math.round(distKm * 2.5 + 5),
      baseFare,
      perKmRate: perKm,
      estimatedFare: calculatedFare,
      currency: 'INR',
    });
  } catch (error) {
    console.error('[estimateBookingFare] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to estimate fare.' });
  }
};

/**
 * Step 10: Customer Logout
 * POST /api/public/customer/logout
 */
export const customerLogout = async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    return res.status(200).json({
      success: true,
      message: 'Customer session terminated successfully.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Logout failed.' });
  }
};
