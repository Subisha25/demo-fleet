import express from 'express';
import {
  createCustomerSession,
  getCustomerProfile,
  updateCustomerProfile,
  getCustomerRides,
  getCustomerRideDetails,
  trackCustomerRide,
  trackPublicGuestBooking,
  getPublicVehicleCategories,
  estimateBookingFare,
  customerLogout,
} from '../services/customerPublicServices';
import {
  sendPublicBookingOtp,
  verifyPublicBookingOtp,
  createPublicBooking,
  getPublicFleets,
} from '../services/publicBookingServices';
import {
  customerAuthMiddleware,
  optionalCustomerAuthMiddleware,
} from '../middleware/customerAuthMiddleware';

const router = express.Router();

/**
 * Customer Mobile API Routes
 * Exclusively for customer passengers with strict isolation from staff/admin systems.
 */

// 1. Mobile OTP Authentication
router.post('/request-otp', sendPublicBookingOtp);
router.post('/send-otp', sendPublicBookingOtp);
router.post('/verify-otp', verifyPublicBookingOtp);

// 2. Customer Session & Profile Management
router.post('/session', createCustomerSession);
router.post('/login', createCustomerSession);
router.get('/profile', customerAuthMiddleware, getCustomerProfile);
router.put('/profile', customerAuthMiddleware, updateCustomerProfile);
router.post('/logout', customerAuthMiddleware, customerLogout);

// 3. Vehicle & Fleet Discovery
router.get('/fleets', getPublicFleets);
router.get('/vehicles/categories', getPublicVehicleCategories);
router.get('/categories', getPublicVehicleCategories);

// 4. Booking Fare Estimation & Creation
router.post('/bookings/estimate', estimateBookingFare);
router.post('/estimate', estimateBookingFare);
router.post('/bookings', optionalCustomerAuthMiddleware, createPublicBooking);
router.post('/create', optionalCustomerAuthMiddleware, createPublicBooking);

// 5. Customer Ride History & Live Tracking (Authenticated)
router.get('/rides', customerAuthMiddleware, getCustomerRides);
router.get('/rides/:bookingCode', customerAuthMiddleware, getCustomerRideDetails);
router.get('/rides/:bookingCode/track', customerAuthMiddleware, trackCustomerRide);

// 6. Guest Ride Tracking (Requires bookingCode + verification proof)
router.get('/bookings/:bookingCode/track', trackPublicGuestBooking);

export default router;
