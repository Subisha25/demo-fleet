import { Request, Response } from 'express';
import { Vendor } from '../models/vendor';
import { Vehicle } from '../models/vehicle';
import { Drivers } from '../models/drivers';
import { Booking } from '../models/booking';
import { Company } from '../models/company';
import { Employee } from '../models/employee';
import { USERS } from "../utils/costants";
import { VehicleType } from '../models/vehicleType';
import { VehicleMaster } from '../models/vehicleMaster';
const { ROLES } = USERS;
import { ORDER } from '../utils/costants';
import { sendNotification } from "../utils/sendNotification";
// import { sendWhatsAppMessage } from '../utils/whatsapp';
// import { sendWhatsAppMessageTwilio } from '../utils/whatsapp';
// import { sendWhatsAppMessageMeta } from '../utils/whatsapp';
import { sendEmailFromTemplate, fetchAllEmailConfs } from "../services/emailConfServices";
import { User } from "../models/user";
import { formatDateTime,formatToIST } from '../utils/formatDateTime';
import moment from "moment-timezone";
import bcrypt from 'bcrypt';
import { dispatchAuditedSms, validateMobileRecipient, validateEmailRecipient } from './smsServices';
import { sendSmsNotifications } from '../utils/smsNotifications';
import { getTenantContext, ROOT_TENANT_ID } from '../context/tenantContext';
import { assertTenantOwnership, isTenantError } from '../utils/tenantGuard';
import { Op } from 'sequelize';
import {
  validateVehicleRegistration,
  validateRequired,
  handleDatabaseError,
} from '../utils/validationUtils';

export const confirmBooking = async (req: any, res: Response) => {
  try {
    const role = (req.role || req.roles || '').toLowerCase();
    const loggedUser = req.userId;
    const { bookingId, driverId, vehicleId, vehicleMasterId } = req.body;

    if (!bookingId || !driverId) {
      return res.status(400).json({ success: false, message: "bookingId and driverId are required" });
    }

    if (role === ROLES.USER || role === ROLES.DRIVER) {
      return res.status(403).json({ success: false, message: "Not Authorized" });
    }

    if (loggedUser) {
      const empData = await Employee.findOne({ where: { employeeId: loggedUser } });
      if (empData) {
        const empRole = (empData.role || '').toLowerCase();
        if (empRole === ROLES.USER || empRole === ROLES.DRIVER) {
          return res.status(403).json({ success: false, message: "Not Authorized" });
        }
      }
    }

    const bookingData = await Booking.findByPk(bookingId);
    if (!bookingData) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }
    assertTenantOwnership(bookingData, "Booking");

    if (String(bookingData.confirmStatus) === String(ORDER.STATUS.CONFIRMED)) {
      return res.status(400).json({ success: false, message: "Booking is already confirmed" });
    }

    const driver = await Drivers.findByPk(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: "Driver not found" });
    }
    assertTenantOwnership(driver, "Driver");

    const bookingTenantId = bookingData.tenantId || ROOT_TENANT_ID;
    const driverTenantId = driver.tenantId || ROOT_TENANT_ID;
    if (bookingTenantId !== driverTenantId) {
      return res.status(403).json({ success: false, message: "Forbidden: Driver does not belong to the booking fleet." });
    }

    let resolvedVehicleId = vehicleId || bookingData.vehicleId || null;
    let resolvedVehicleMasterId = vehicleMasterId || bookingData.vehicleMasterId || null;

    if (vehicleId) {
      const vehicleCheck = await Vehicle.findByPk(vehicleId);
      if (!vehicleCheck) {
        return res.status(404).json({ success: false, message: "Vehicle not found" });
      }
      assertTenantOwnership(vehicleCheck, "Vehicle");
      const vehicleTenantId = vehicleCheck.tenantId || ROOT_TENANT_ID;
      if (bookingTenantId !== vehicleTenantId) {
        return res.status(403).json({ success: false, message: "Forbidden: Vehicle does not belong to the booking fleet." });
      }
    }

    if (vehicleMasterId) {
      const vmCheck = await VehicleMaster.findByPk(vehicleMasterId);
      if (vmCheck) {
        assertTenantOwnership(vmCheck, "VehicleMaster");
      }
    } else if (resolvedVehicleId && !resolvedVehicleMasterId) {
      const defaultVm = await VehicleMaster.findOne({ where: { vehicleId: resolvedVehicleId } });
      if (defaultVm) {
        resolvedVehicleMasterId = defaultVm.vehicleMasterId;
      }
    }

    // 🔹 Update Booking Status
    const updateConfirm = await Booking.update(
      {
        confirmStatus: ORDER.STATUS.CONFIRMED,
        bookingStatus: ORDER.STATUS.CONFIRMED,
        driverId,
        vehicleId: resolvedVehicleId,
        vehicleMasterId: resolvedVehicleMasterId
      },
      {
        where: { bookingId }
      }
    );

    if (updateConfirm[0] === 0) {
      return res.status(200).json({ message: 'No matching bookings found to update' });
    }

    // 🔹 Fetch booking with relations for notifications
    const booking = await Booking.findByPk(bookingId);
    const user = booking ? await User.findByPk(booking.userId) : null;
    const vehicle = resolvedVehicleId ? await Vehicle.findByPk(resolvedVehicleId, {
      include: [{ model: VehicleMaster, as: "vehicleMaster", required: false }],
    }) : null;
    //push notification
    try {
      const driverToken = await Drivers.findOne({
        where: { driverId },
      });
    
      const fcm_token = driverToken?.fcm_token;
      const user_fcm_token = user?.fcm_token;
      console.log("driver confirm booking ",fcm_token);
      if (!fcm_token) {
        console.log("No FCM token found for driver:", driverId);
       // return;
      }
      if(!user_fcm_token) {
        console.log("No FCM token found for driver:", driverId);
       // return;
      }
    
      await sendNotification(fcm_token, `Hi ${driverToken?.driverName}, Booking assigned, pls check..`, `Booking assigned for ${driverToken?.driverName}`);
      await sendNotification(user_fcm_token, `Hi ${user?.username}, Booking confirmed, pls check..`, `Booking confirmed for ${user?.username}`);
      
    } catch (error: any) {
      console.error("Notification send error:", error);
    }

    // let formattedBookingDate = "";
    // if (booking?.bookingDate && booking?.bookingTime) {
    //   const bookingDateTime = new Date(`${booking.bookingDate}T${booking.bookingTime}`);
    //   formattedBookingDate = formatDateTime(bookingDateTime);
    // } else if (booking?.bookingDate) {
    //   formattedBookingDate = formatDateTime(new Date(booking.bookingDate));
    // }

  const formattedBookingDate = formatToIST(booking?.bookingDate, booking?.bookingTime);
  console.log("Formatted:", formattedBookingDate);

    // Parse booking pickup datetime (prefer booking.bookingDate which usually has offset)
    let pickupMoment: moment.Moment | null = null;
    try {
      if (booking?.bookingDate) {
        // preserves any provided offset like "+05:30"
        pickupMoment = moment.parseZone(booking.bookingDate);
      } else if (booking?.bookingDate && booking?.bookingTime) {
        // fallback if date and time stored separately
        pickupMoment = moment.tz(
          `${booking.bookingDate} ${booking.bookingTime}`,
          "YYYY-MM-DD HH:mm:ss",
          "Asia/Kolkata"
        );
      }
    } catch (e) {
      console.log("pickupMoment parse error:", e);
      pickupMoment = null;
    }

    const now = moment();
    const shouldSendSms =
      !!(pickupMoment && pickupMoment.isValid() && pickupMoment.isAfter(now));

    if (!pickupMoment || !pickupMoment?.isValid()) {
      console.log("Could not parse pickup datetime; SMS will be skipped to avoid wrong notifications.");
    }
    console.log(
      "pickupMoment:",
      pickupMoment ? pickupMoment.toISOString() : "n/a",
      "shouldSendSms:",
      shouldSendSms
    );
      console.log("need email.",booking?.user?.company?.needEmail);
      
       let needEmail = true;
      
          if (user?.companyId) {
            const company = await Company.findByPk(
              user.companyId,
              { attributes: ["needEmail"] }
            );
            needEmail = company ? company.needEmail !== false : true;
          }
   if(needEmail && shouldSendSms === true)
          {
            console.log(" Company has enabled email notifications.");
    // 🔹 Get email templates dynamically
    const emailConfigs = await fetchAllEmailConfs();
    const orderConfirmConf = emailConfigs.find((conf: any) => conf.emailCode === "ORDER_CONFIRMATION_NOTIF");
    const driverConfirmConf = emailConfigs.find((conf: any) => conf.emailCode === "ORDER_CONFIRMATION_DRIVER");
    
    // ✅ Fetch exact selected vehicleMaster (BEST)
    const vehicleMaster = await VehicleMaster.findByPk(vehicleMasterId, {
      include: [{ model: Vehicle, as: "vehicle", required: false, attributes: ["vehicleId", "vehicleName"] }],
    });

    const vehicleName = vehicleMaster?.vehicle?.vehicleName ?? "";
    const vehicleNumber = vehicleMaster?.vehicleNumber ?? "";
    //const vehicleModelName = vehicleMaster?.vehicleModelName ?? "";
    console.log("vehic num ",booking?.vehicle?.vehicleMaster?.vehicleNumber);
    try {
      const pickupLabel =
        booking?.pickupArea ||
        booking?.pickupAirport ||
        booking?.pickupStation ||
        booking?.pickupPoint ||
        "";

    console.log("driverdetails email send ",driver?.phno);
    // 🔹 Send email to USER
    if (user?.email && orderConfirmConf) {
      await sendEmailFromTemplate(orderConfirmConf.emailCode, {
        ...(booking?.tenantId ? { tenantId: String(booking.tenantId) } : {}),
        UserName: user?.username ?? "",
        UserEmail: user?.email ?? "",
        OrderNumber: booking?.bookingCode ?? "",
        BookingDetails: `
          Pickup: ${pickupLabel}${booking?.pickupCity ? `, ${booking.pickupCity}` : ""}<br/>
          Drop:  ${booking?.dropPoint ?? ""}<br/>
          Date: ${formattedBookingDate}
        `,
        DriverDetails: `
          Driver: ${driver?.driverName ?? ""}<br/>
          Driver_Phno: ${driver?.phno ?? ""}<br/>
        Vehicle: ${vehicleName ?? ""}</br/>
        Vehicle Number: ${vehicleNumber ?? ""}<br/>
        `,
        WEB_SITE_NAME: "www.fleetflow.com",
        WEB_SITE_EMAIL: "support@fleetflow.com",
        CONTACT_NO: "+91 98417 22675",

      });
    }

    const driverEmail = driver?.driverEmail;

   if (driverEmail && driverConfirmConf) {
  await sendEmailFromTemplate(driverConfirmConf.emailCode, {
    ...(booking?.tenantId ? { tenantId: String(booking.tenantId) } : {}),
    to: driverEmail,  
    DriverName: driver?.driverName ?? "",
    OrderNumber: booking?.bookingCode ?? "",
    BookingDetails: `
      Pickup: ${pickupLabel}${booking?.pickupCity ? `, ${booking.pickupCity}` : ""}<br/>
      Drop: ${booking?.dropPoint ?? ""}<br/>
      BookingDate: ${formattedBookingDate}
    `,
    UserDetails: `
      Customer: ${user?.username ?? ""}<br/>
      Moblie:  ${user?.mobile ?? ""}<br/>
      Email: ${user?.email ?? ""}<br/>
    `
  });
}
   }
      
    catch (error: any) {
    console.error('email send error:', error);
    // res.status(500).json({
    //   success: false,
    //   message: 'Error email error',
    //   error: error.message
    // });
  }
} else {
  console.log(" Company has disabled email notifications.");
}

// SMS services when booking confirmed - centralized helper
    try {
      await sendSmsNotifications({ booking, user, driver, vehicle, formattedBookingDate, shouldSendSms });
    } catch (smsErr: any) {
      console.error('SMS send error (ignored to preserve confirmation):', smsErr);
    }

    return res.status(200).json({
      success: true,
      message: 'Booking confirmed successfully',
      updateConfirm
    });

  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ success: false, message: err.message || "Cross-tenant access denied" });
    }
    console.error('Update Confirm Status Error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const confirmBookingforWeb = async (req: any, res: Response) => {
  try {
    const role = (req.role || req.roles || '').toLowerCase();
    const loggedUser = req.userId;

    const { bookingId, driverId, vehicleId, vehicleMasterId } = req.body;

    if (!bookingId || !driverId) {
      return res.status(400).json({
        success: false,
        message: "bookingId and driverId are required",
      });
    }

    if (role === ROLES.USER || role === ROLES.DRIVER) {
      return res.status(403).json({ success: false, message: "Not Authorized" });
    }

    if (loggedUser) {
      const empData = await Employee.findOne({ where: { employeeId: loggedUser } });
      if (empData) {
        const empRole = (empData.role || '').toLowerCase();
        if (empRole === ROLES.USER || empRole === ROLES.DRIVER) {
          return res.status(403).json({ success: false, message: "Not Authorized" });
        }
      }
    }

    const bookingData = await Booking.findByPk(bookingId);
    if (!bookingData) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }
    assertTenantOwnership(bookingData, "Booking");

    if (String(bookingData.confirmStatus) === String(ORDER.STATUS.CONFIRMED)) {
      return res.status(400).json({ success: false, message: "Booking is already confirmed" });
    }

    const driver = await Drivers.findByPk(driverId);
    if (!driver) {
      return res.status(404).json({ success: false, message: "Driver not found" });
    }
    assertTenantOwnership(driver, "Driver");

    const bookingTenantId = bookingData.tenantId || ROOT_TENANT_ID;
    const driverTenantId = driver.tenantId || ROOT_TENANT_ID;
    if (bookingTenantId !== driverTenantId) {
      return res.status(403).json({ success: false, message: "Forbidden: Driver does not belong to the booking fleet." });
    }

    let resolvedVehicleId = vehicleId || bookingData.vehicleId || null;
    let resolvedVehicleMasterId = vehicleMasterId || bookingData.vehicleMasterId || null;

    if (vehicleId) {
      const vehicleCheck = await Vehicle.findByPk(vehicleId);
      if (!vehicleCheck) {
        return res.status(404).json({ success: false, message: "Vehicle not found" });
      }
      assertTenantOwnership(vehicleCheck, "Vehicle");
      const vehicleTenantId = vehicleCheck.tenantId || ROOT_TENANT_ID;
      if (bookingTenantId !== vehicleTenantId) {
        return res.status(403).json({ success: false, message: "Forbidden: Vehicle does not belong to the booking fleet." });
      }
    }

    if (vehicleMasterId) {
      const vmCheck = await VehicleMaster.findByPk(vehicleMasterId);
      if (vmCheck) {
        assertTenantOwnership(vmCheck, "VehicleMaster");
      }
    } else if (resolvedVehicleId && !resolvedVehicleMasterId) {
      const defaultVm = await VehicleMaster.findOne({ where: { vehicleId: resolvedVehicleId } });
      if (defaultVm) {
        resolvedVehicleMasterId = defaultVm.vehicleMasterId;
      }
    }

    // ✅ Update Booking Status + store vehicleMasterId
    const updateConfirm = await Booking.update(
      {
        confirmStatus: ORDER.STATUS.CONFIRMED,
        bookingStatus: ORDER.STATUS.CONFIRMED,
        driverId,
        vehicleId: resolvedVehicleId,
        vehicleMasterId: resolvedVehicleMasterId,
      },
      { where: { bookingId } }
    );

    if (updateConfirm[0] === 0) {
      return res.status(200).json({ success: true, message: "No matching bookings found to update" });
    }

    // 🔹 Fetch booking for notifications
    const booking = await Booking.findByPk(bookingId);
    const user = booking ? await User.findByPk(booking.userId) : null;

    // ✅ Fetch exact selected vehicleMaster (BEST)
    const vehicleMaster = resolvedVehicleMasterId ? await VehicleMaster.findByPk(resolvedVehicleMasterId, {
      include: [{ model: Vehicle, as: "vehicle", required: false, attributes: ["vehicleId", "vehicleName"] }],
    }) : null;

    const vehicleName = vehicleMaster?.vehicle?.vehicleName ?? "";
    const vehicleNumber = vehicleMaster?.vehicleNumber ?? "";
    const vehicleModelName = vehicleMaster?.vehicleModelName ?? "";

    const formattedBookingDate = formatToIST(booking?.bookingDate, booking?.bookingTime);

    // Parse pickupMoment
    let pickupMoment: moment.Moment | null = null;
    try {
      if (booking?.bookingDate && booking?.bookingTime) {
        const dateOnly = moment(booking.bookingDate).format("YYYY-MM-DD");
        const combined = `${dateOnly} ${booking.bookingTime}`;
        pickupMoment = moment.tz(combined, "YYYY-MM-DD HH:mm:ss", "Asia/Kolkata");
      }
    } catch (err) {
      console.log("pickupMoment parse error:", err);
      pickupMoment = null;
    }

    const now = moment().tz("Asia/Kolkata");
    const shouldSendSms = !!pickupMoment && pickupMoment.isValid() && pickupMoment.isAfter(now);

    // Company needEmail
    let needEmail = true;
    if (user?.companyId) {
      const company = await Company.findByPk(user.companyId, { attributes: ["needEmail"] });
      needEmail = company ? company.needEmail !== false : true;
    }

    // ✅ EMAIL
    if (needEmail && shouldSendSms === true) {
      const emailConfigs = await fetchAllEmailConfs();
      const orderConfirmConf = emailConfigs.find((conf: any) => conf.emailCode === "ORDER_CONFIRMATION_NOTIF");
      const driverConfirmConf = emailConfigs.find((conf: any) => conf.emailCode === "ORDER_CONFIRMATION_DRIVER");

      try {
        const pickupLabel =
          booking?.pickupArea ||
          booking?.pickupAirport ||
          booking?.pickupStation ||
          booking?.pickupPoint ||
          "";
        // User email
        if (user?.email && orderConfirmConf) {
          await sendEmailFromTemplate(orderConfirmConf.emailCode, {
            ...(booking?.tenantId ? { tenantId: String(booking.tenantId) } : {}),
            UserName: user?.username ?? "",
            UserEmail: user?.email ?? "",
            OrderNumber: booking?.bookingCode ?? "",
            BookingDetails: `
              Pickup: ${pickupLabel}${booking?.pickupCity ? `, ${booking.pickupCity}` : ""}<br/>
              Drop:  ${booking?.dropPoint ?? ""}<br/>
              Pickup Date: ${formattedBookingDate}
            `,
            DriverDetails: `
              Driver: ${driver?.driverName ?? ""}<br/>
              Driver_Phno: ${driver?.phno ?? ""}<br/>
              Vehicle: ${vehicleName}<br/>
              Vehicle No: ${vehicleNumber}<br/>
            `,
            GraceDetails: `
              WEB_SITE_NAME: "www.fleetflow.com" <br/>
              WEB_SITE_EMAIL: "support@fleetflow.com" <br/>
              CONTACT_NO: "+91 98417 22675"<br/>
            `,
          });
        }

        // Driver email
        const driverEmail = driver?.driverEmail;
        if (driverEmail && driverConfirmConf) {
          await sendEmailFromTemplate(driverConfirmConf.emailCode, {
            ...(booking?.tenantId ? { tenantId: String(booking.tenantId) } : {}),
            to: driverEmail,
            DriverName: driver?.driverName ?? "",
            OrderNumber: booking?.bookingCode ?? "",
            BookingDetails: `
              Pickup: ${pickupLabel}${booking?.pickupCity ? `, ${booking.pickupCity}` : ""}<br/>
              Drop: ${booking?.dropPoint ?? ""}<br/>
              BookingDate: ${formattedBookingDate}
            `,
            UserDetails: `
              Customer: ${user?.username ?? ""}<br/>
              Moblie:  ${user?.mobile ?? ""}<br/>
              Email: ${user?.email ?? ""}<br/>
            `,
            VehicleDetails: `
              Vehicle: ${vehicleName}<br/>
              Vehicle No: ${vehicleNumber}<br/>
              Model: ${vehicleModelName}<br/>
            `,
          });
        }
      } catch (emailErr: any) {
        console.error("email send error:", emailErr);
      }
    } else {
      console.log("Company has disabled email OR shouldSendSms false");
    }

    // ✅ SMS (centralized) - fails gracefully without breaking confirmation
    try {
      await sendSmsNotifications({
        booking,
        user,
        driver,
        vehicle: {
          vehicleName,
          vehicleNumber,
          vehicleModelName,
          vehicleMasterId: resolvedVehicleMasterId,
          vehicleId: resolvedVehicleId,
        },
        formattedBookingDate,
        shouldSendSms,
      });
    } catch (smsErr: any) {
      console.error("SMS send error (ignored to preserve confirmation):", smsErr);
    }

    return res.status(200).json({
      success: true,
      message: "Booking confirmed successfully",
      updateConfirm,
      stored: { vehicleId: resolvedVehicleId, vehicleMasterId: resolvedVehicleMasterId }, // ✅ for quick verify
      bookingId,
    });
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ success: false, message: err.message || "Cross-tenant access denied" });
    }
    console.error("Update Confirm Status Error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};



// Get All Vendors (Filtered by tenant and deleted status)
export const getAllVendors = async (req: any, res: Response) => {
  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const { status } = req.query;
    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;
    const isPlatformAdmin = ctx?.isPlatformSuperAdmin;

    const tenantCondition = isPlatformAdmin && !req.headers['x-tenant-id']
      ? {}
      : tenantId === ROOT_TENANT_ID
        ? { [Op.or]: [{ tenantId: ROOT_TENANT_ID }, { tenantId: null }] }
        : { tenantId };

    let vendors;
    if (status === '1') {
      vendors = await Vendor.unscoped().findAll({
        where: { isDeleted: true, ...tenantCondition },
        order: [["createdAt", "DESC"]],
      });
    } else {
      vendors = await Vendor.findAll({
        where: { isDeleted: false, ...tenantCondition },
        order: [["createdAt", "DESC"]],
      });
    }
    res.status(200).json({ message: 'Vendors retrieved successfully', vendors });
    return;

  } catch (err: any) {
    res.status(500).json({ error: err.message || err });
  }
};

// Get Vendor by ID
export const getVendorById = async (req: any, res: Response) => {
  const { vendorId } = req.params;

  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const vendor = await Vendor.findByPk(vendorId, {
      include: [
        {
          model: Vehicle, required: false,
          as: 'vehicles'
        }
      ]
    });

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }
    assertTenantOwnership(vendor, 'Vendor');

    res.status(200).json({ message: 'Vendor retrieved successfully', vendor });
    return;
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ message: err.message });
    }
    res.status(500).json({ error: err.message || err });
  }
};

// Update Vendor
export const updateVendor = async (req: any, res: Response) => {
  const { vendorId } = req.params;
  const updateData = req.body;

  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const vendor = await Vendor.findByPk(vendorId);

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }
    assertTenantOwnership(vendor, 'Vendor');

    const ctx = getTenantContext();
    const tenantId = vendor.tenantId || ctx?.tenantId || ROOT_TENANT_ID;

    // Check if email is being updated and if it already exists within the tenant
    if (updateData.email && updateData.email !== vendor.email) {
      const existingVendor = await Vendor.findOne({
        where: {
          email: updateData.email,
          tenantId,
          vendorId: { [Op.ne]: vendorId }
        }
      });
      if (existingVendor) {
        return res.status(400).json({ message: 'Email already exists for another vendor in this fleet' });
      }
    }

    // Check if phone number is being updated and if it already exists within the tenant
    if (updateData.phno && updateData.phno !== vendor.phno) {
      const existingPhone = await Vendor.findOne({
        where: {
          phno: updateData.phno,
          tenantId,
          vendorId: { [Op.ne]: vendorId }
        }
      });
      if (existingPhone) {
        return res.status(400).json({ message: 'Phone number already exists for another vendor in this fleet' });
      }
    }

    await vendor.update(updateData);

    res.status(200).json({ message: 'Vendor updated successfully', vendor });
    return;
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ message: err.message });
    }
    res.status(500).json({ error: err.message || err });
  }
};

// Delete Vendor
export const deleteVendor = async (req: any, res: Response) => {
  const { vendorId } = req.params;

  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const vendor = await Vendor.unscoped().findByPk(vendorId);

    if (!vendor) {
      return res.status(404).json({ message: 'Vendor not found' });
    }
    assertTenantOwnership(vendor, 'Vendor');

    await vendor.update({ isDeleted: true });

    res.status(200).json({ message: 'Owner deleted successfully' });
    return;
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ message: err.message });
    }
    res.status(500).json({ error: err.message || err });
  }
};

// Create Driver (with tenant isolation and exact field error extraction)
export const createDriver = async (req: any, res: Response) => {
  const { driverName, driverEmail, phno, password, city, state, country, address,
    licenseNo, licExpDate, pincode, vehicleTypeId, trackingSource } = req.body;
  try {
    const drole = req.role;
    if (drole === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }
    const role = ROLES.DRIVER;
    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    if (!driverName || !String(driverName).trim()) {
      return res.status(400).json({ message: 'Driver name is required', field: 'driverName' });
    }

    // Validate phone number format and dummy protection
    const phoneValidation = validateMobileRecipient(phno);
    if (!phoneValidation.valid) {
      return res.status(400).json({ message: phoneValidation.error || 'Please provide a valid 10-digit mobile number', field: 'phno' });
    }
    const cleanPhone = phoneValidation.normalizedPhone;

    // Check active driver with same phone in this fleet
    const existing = await Drivers.unscoped().findOne({
      where: { phno: cleanPhone, tenantId, isDeleted: false }
    });
    if (existing) {
      return res.status(409).json({ message: 'Phone number already exists in this fleet', field: 'phno' });
    }

    // Check email if provided
    let cleanEmail: string | null = null;
    if (driverEmail && String(driverEmail).trim() !== '') {
      const emailValidation = validateEmailRecipient(driverEmail);
      if (!emailValidation.valid) {
        return res.status(400).json({ message: emailValidation.error || 'Please provide a valid email address', field: 'driverEmail' });
      }
      cleanEmail = emailValidation.normalizedEmail;
      const existingEmail = await Drivers.unscoped().findOne({
        where: { driverEmail: cleanEmail, tenantId, isDeleted: false }
      });
      if (existingEmail) {
        return res.status(409).json({ message: 'Email already exists for another driver in this fleet', field: 'driverEmail' });
      }
    }

    // Validate license expiration date safely
    let safeLicExpDate: Date | null = null;
    if (licExpDate && String(licExpDate).trim() !== '') {
      const parsedDate = new Date(licExpDate);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ message: 'Invalid license expiry date format', field: 'licExpDate' });
      }
      safeLicExpDate = parsedDate;
    }

    // If vehicleTypeId is provided, validate it belongs to this fleet or root
    if (vehicleTypeId) {
      const vt = await VehicleType.findByPk(vehicleTypeId);
      if (!vt) {
        return res.status(404).json({ message: 'Vehicle type not found', field: 'vehicleTypeId' });
      }
      if (vt.tenantId && vt.tenantId !== tenantId && vt.tenantId !== ROOT_TENANT_ID) {
        return res.status(403).json({ message: 'Selected vehicle type does not belong to your fleet', field: 'vehicleTypeId' });
      }
    }

    const rawPassword = (password && String(password).trim() !== '') ? String(password).trim() : 'Driver@123';
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    // If a soft-deleted record exists for this phone in this tenant, restore and update it
    const softDeleted = await Drivers.unscoped().findOne({
      where: { phno: cleanPhone, tenantId, isDeleted: true }
    });

    let driver: Drivers;
    if (softDeleted) {
      await softDeleted.update({
        driverName: String(driverName).trim(),
        driverEmail: cleanEmail,
        password: hashedPassword,
        city: city || null,
        state: state || null,
        country: country || null,
        address: address || null,
        role,
        pincode: pincode || null,
        licenseNo: licenseNo || null,
        licExpDate: safeLicExpDate,
        vehicleTypeId: vehicleTypeId || null,
        trackingsource: trackingSource || null,
        isDeleted: false,
      });
      driver = softDeleted;
    } else {
      driver = await Drivers.create({
        driverName: String(driverName).trim(),
        driverEmail: cleanEmail,
        phno: cleanPhone,
        password: hashedPassword,
        city: city || null,
        state: state || null,
        country: country || null,
        address: address || null,
        role,
        pincode: pincode || null,
        licenseNo: licenseNo || null,
        licExpDate: safeLicExpDate,
        vehicleTypeId: vehicleTypeId || null,
        trackingsource: trackingSource || null,
        tenantId,
        isDeleted: false,
      });
    }

    const driverWithVehicle = await Drivers.findOne({
      where: { driverId: driver.driverId },
      include: [{
        model: Vehicle, required: false,
        include: [{ model: VehicleType, required: false }]
      }]
    });

    // Send email notification if email provided
    let emailSent = false;
    if (cleanEmail) {
      try {
        await sendEmailFromTemplate('DRIVER_REGISTRATION_EMAIL_TO_DRIVER', {
          DriverName: driver.driverName,
          DriverEmail: cleanEmail,
          DriverPhone: driver.phno,
          Password: rawPassword,
          to: cleanEmail
        });
        emailSent = true;
      } catch (emailErr: any) {
        console.error('Driver creation email notification failed:', emailErr?.message || emailErr);
      }
    }

    // Send SMS notification to driver's registered phone
    let smsSent = false;
    try {
      const smsRes = await dispatchAuditedSms({
        recipient: cleanPhone,
        templateCode: 'DRIVER_WELCOME_SMS',
        message: `Welcome to FleetFlow Fleet, ${driver.driverName}! Your driver account is active. Mobile: ${cleanPhone}.`,
        referenceEntity: 'DRIVER',
        referenceId: driver.driverId,
        tenantId,
        metadata: { driverId: driver.driverId, driverName: driver.driverName }
      });
      smsSent = smsRes.success;
    } catch (smsErr: any) {
      console.error('Driver creation SMS notification failed:', smsErr?.message || smsErr);
    }

    return res.status(201).json({
      message: 'Driver registered successfully',
      notifications: { emailSent, smsSent },
      driver: driverWithVehicle
    });

  } catch (err: any) {
    console.error('Driver creation error:', err);
    if (isTenantError(err)) {
      return res.status(403).json({ message: err.message });
    }
    if (err?.name === 'SequelizeUniqueConstraintError' || err?.name === 'SequelizeValidationError') {
      const field = err.errors?.[0]?.path || 'field';
      const msg = err.errors?.[0]?.message || `${field} failed validation`;
      return res.status(400).json({
        message: msg.includes('must be unique') ? `${field} already exists` : msg,
        field,
        errors: err.errors
      });
    }
    return res.status(400).json({
      message: err.message || 'Failed to create driver',
      errors: err.errors
    });
  }
};

// export const createVehicleType = async (req: any, res: Response) => {
//   const { vehicleType, AdvanceBookingHours, seatCapacity, priorMinutes, bookingType } = req.body;

//   try {
//     const role = req.role;
//     if (role === ROLES.USER) {
//       return res.status(403).json({ message: "Not Authorized" });
//     }

//     // ✅ validate bookingType
//     const bt = String(bookingType || "").toLowerCase().trim();
//     if (!["regular", "monthly"].includes(bt)) {
//       return res.status(400).json({ message: "Invalid bookingType. Use regular or monthly." });
//     }

//     const existing = await VehicleType.findOne({ where: { vehicleType } });
//     if (existing) return res.status(400).json({ message: "Vehicle already registered" });

//     const vehiType = await VehicleType.create({
//       vehicleType,
//       AdvanceBookingHours,
//       seatCapacity: Number(seatCapacity),
//       priorMinutes: Number(priorMinutes ?? 0),
//       bookingType: bt, // ✅ NEW
//     });

//     return res.status(201).json({ message: "Vehicle type created successfully", vehiType });
//   } catch (err) {
//     return res.status(500).json({ error: err });
//   }
// };


// export const createVehicleType = async (req: any, res: Response) => {
//   const { vehicleType, AdvanceBookingHours, seatCapacity, priorMinutes } = req.body; // ✅ NEW
//   try {
//     const role = req.role;
//     if (role === ROLES.USER) {
//       return res.status(403).json({ message: 'Not Authorized' });
//     }

//     const existing = await VehicleType.findOne({ where: { vehicleType } });
//     if (existing) return res.status(400).json({ message: 'Vehicle already registered' });

//     const vehiType = await VehicleType.create({
//       vehicleType,
//       AdvanceBookingHours,
//       seatCapacity,
//       priorMinutes: Number(priorMinutes ?? 0), // ✅ NEW (safe default)
//     });

//     res.status(201).json({ message: 'Vehicle type created successfully', vehiType });
//     return;

//   } catch (err) {
//     res.status(500).json({ error: err });
//   }
// };

// export const createVehicleType = async (req: any, res: Response) => {
//   const { vehicleType, AdvanceBookingHours, seatCapacity } = req.body;
//   try {
//     const role = req.role;
//     if (role === ROLES.USER) {
//       return res.status(403).json({ message: 'Not Authorized' });
//     }

//     const existing = await VehicleType.findOne({ where: { vehicleType } });
//     if (existing) return res.status(400).json({ message: 'Vehicle already registered' });

//     const vehiType = await VehicleType.create({ vehicleType, AdvanceBookingHours, seatCapacity });

//     res.status(201).json({ message: 'Vehicle type created successfully', vehiType });
//     return;

//   } catch (err) {
//     res.status(500).json({ error: err });
//   }
// };


export const createVehicleType = async (req: any, res: Response) => {
  const { vehicleType, seatCapacity, priorMinutes } = req.body;
  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ success: false, message: 'Not Authorized' });
    }

    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    const nameCheck = validateRequired(vehicleType, 'Vehicle type', 2);
    if (!nameCheck.valid) {
      return res.status(400).json({ success: false, message: nameCheck.error, field: 'vehicleType', errors: { vehicleType: nameCheck.error } });
    }

    const cleanVehicleType = nameCheck.normalized;
    const existing = await VehicleType.findOne({ where: { vehicleType: cleanVehicleType, tenantId, isDeleted: false } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'This vehicle type is already registered in this fleet.', field: 'vehicleType', errors: { vehicleType: 'This vehicle type is already registered in this fleet.' } });
    }

    const capacityNum = Number(seatCapacity);
    if (isNaN(capacityNum) || capacityNum <= 0) {
      return res.status(400).json({ success: false, message: 'Seat capacity must be a positive number.', field: 'seatCapacity', errors: { seatCapacity: 'Seat capacity must be a positive number.' } });
    }

    const vehicleImg = req.files ? (req.files as Express.Multer.File[]).map(file => file.filename) : [];

    const vehiType = await VehicleType.create({
      vehicleType: cleanVehicleType,
      seatCapacity: capacityNum,
      vehicleImg,
      priorMinutes: Number(priorMinutes ?? 0),
      tenantId
    });

    return res.status(201).json({ success: true, message: 'Vehicle type created successfully', vehiType });

  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ success: false, message: err.message });
    }
    return handleDatabaseError(err, res, 'Failed to create vehicle type.');
  }
};

export const createVehicle = async (req: any, res: Response) => {
  const {
    vehicleName,
    vehicleTypeId,
    manufacturing,
    availableStatus
  } = req.body;

  const vehicleImg = req.files ? (req.files as Express.Multer.File[]).map(file => file.filename) : [];

  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ success: false, message: 'Not Authorized' });
    }

    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    const nameCheck = validateRequired(vehicleName, 'Vehicle name', 2);
    if (!nameCheck.valid) {
      return res.status(400).json({ success: false, message: nameCheck.error, field: 'vehicleName', errors: { vehicleName: nameCheck.error } });
    }

    if (!vehicleTypeId) {
      return res.status(400).json({ success: false, message: 'Please select a vehicle type.', field: 'vehicleTypeId', errors: { vehicleTypeId: 'Please select a vehicle type.' } });
    }

    const vt = await VehicleType.findByPk(vehicleTypeId);
    if (!vt) {
      return res.status(404).json({ success: false, message: 'Vehicle type not found', field: 'vehicleTypeId' });
    }
    if (vt.tenantId && vt.tenantId !== tenantId && vt.tenantId !== ROOT_TENANT_ID) {
      return res.status(403).json({ success: false, message: 'Selected vehicle type does not belong to your fleet', field: 'vehicleTypeId' });
    }

    const cleanVehicleName = nameCheck.normalized;
    const existing = await Vehicle.findOne({ where: { vehicleTypeId, vehicleName: cleanVehicleName, tenantId, isDeleted: false } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'This vehicle model is already registered in this fleet.', field: 'vehicleName', errors: { vehicleName: 'This vehicle model is already registered in this fleet.' } });
    }

    const vehicle = await Vehicle.create({
      vehicleName: cleanVehicleName,
      vehicleTypeId,
      manufacturing: manufacturing || 'Commercial',
      vehicleImg,
      availableStatus: availableStatus || 'available',
      tenantId
    });

    return res.status(201).json({ success: true, message: 'Vehicle added successfully', vehicle });
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ success: false, message: err.message });
    }
    return handleDatabaseError(err, res, 'Failed to create vehicle.');
  }
};

export const createVehicleMaster = async (req: any, res: Response) => {
  const { vehicleNumber, vehicleId, vendorId } = req.body;
  try {
    const role = req.role;
    if (role === ROLES.USER) {
      return res.status(403).json({ success: false, message: 'Not Authorized' });
    }

    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    const regCheck = validateVehicleRegistration(vehicleNumber);
    if (!regCheck.valid) {
      return res.status(400).json({ success: false, message: regCheck.error || 'Please enter a valid vehicle registration number.', field: 'vehicleNumber', errors: { vehicleNumber: regCheck.error || 'Please enter a valid vehicle registration number.' } });
    }
    const cleanVehicleNumber = regCheck.normalized;

    if (!vehicleId) {
      return res.status(400).json({ success: false, message: 'Please select a vehicle model.', field: 'vehicleId', errors: { vehicleId: 'Please select a vehicle model.' } });
    }

    if (!vendorId) {
      return res.status(400).json({ success: false, message: 'Please select an owner.', field: 'vendorId', errors: { vendorId: 'Please select an owner.' } });
    }

    // Check duplicate vehicle registration within this tenant
    const existingVehicleNumber = await VehicleMaster.findOne({
      where: { vehicleNumber: cleanVehicleNumber, tenantId, isDeleted: 0 }
    });
    if (existingVehicleNumber) {
      return res.status(409).json({
        success: false,
        message: 'This vehicle number is already registered.',
        field: 'vehicleNumber',
        errors: { vehicleNumber: 'This vehicle number is already registered.' }
      });
    }

    // Fetch vehicle details + validate tenant
    const vehicleData = await Vehicle.findByPk(vehicleId, {
      include: [{ model: VehicleType, required: false, attributes: ['vehicleType'] }]
    });

    if (!vehicleData) {
      return res.status(404).json({ success: false, message: 'Vehicle model not found' });
    }
    if (vehicleData.tenantId && vehicleData.tenantId !== tenantId) {
      return res.status(403).json({ success: false, message: 'Selected vehicle model does not belong to your fleet' });
    }

    // Fetch owner details + validate tenant
    const vendorData = await Vendor.findByPk(vendorId);
    if (!vendorData) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }
    if (vendorData.tenantId && vendorData.tenantId !== tenantId) {
      return res.status(403).json({ success: false, message: 'Selected owner does not belong to your fleet' });
    }

    const vehicleMaster = await VehicleMaster.create({
      vehicleNumber: cleanVehicleNumber,
      vehicleId,
      vendorId,
      vehicleModelName: vehicleData.vehicleName,
      vehicleTypeId: vehicleData.vehicleTypeId,
      vehicleType: vehicleData.vehicleType?.vehicleType || '',
      vendorName: vendorData.vendorName,
      tenantId
    });

    return res.status(201).json({ success: true, message: 'Vehicle registered successfully', vehicleMaster });
  } catch (err: any) {
    if (isTenantError(err)) {
      return res.status(403).json({ success: false, message: err.message });
    }
    return handleDatabaseError(err, res, 'Failed to register vehicle.');
  }
};


export const updateBookingVehicleDriver = async (req: any, res: Response) => {
  try {
    const role = req.role;
    const { bookingId, driverId, vehicleId, vehicleMasterId } = req.body;

    console.log("updateBookingVehicleDriver:", { bookingId, driverId, vehicleId, vehicleMasterId });

    if (role === ROLES.USER) {
      return res.status(403).json({ message: "Not Authorized" });
    }

    if (!bookingId || !driverId || !vehicleId || !vehicleMasterId) {
      return res.status(400).json({
        message: "bookingId, driverId, vehicleId, vehicleMasterId are required",
      });
    }

    // ✅ Check VehicleMaster (selected one)
    const vm = await VehicleMaster.findByPk(vehicleMasterId);

    if (!vm) {
      return res.status(404).json({ message: "VehicleMaster not found" });
    }

    // ✅ optional safety: ensure vehicleId matches vehicleMaster.vehicleId
    if (vm.vehicleId !== vehicleId) {
      return res.status(400).json({
        message: "Selected vehicleId and vehicleMasterId mismatch",
      });
    }

    // ✅ Update booking (store both)
    const updateBooking = await Booking.update(
      {
        driverId,
        vehicleId,
        vehicleMasterId,
        preferredType: vm.vehicleType || null, // ✅ vehicleType from vehicleMaster
      },
      { where: { bookingId } }
    );
    console.log("con ",updateBooking);
    if (updateBooking[0] === 0) {
      return res.status(200).json({ message: "No booking updated" });
    }

    // ---- Pickup time logic (same as yours but fixed) ----
    const bookings = await Booking.findOne({ where: { bookingId } });

    let pickupMoment: moment.Moment | null = null;
    try {
      if (bookings?.bookingDate && bookings?.bookingTime) {
        const dateOnly = moment(bookings.bookingDate).format("YYYY-MM-DD");
        pickupMoment = moment.tz(
          `${dateOnly} ${bookings.bookingTime}`,
          "YYYY-MM-DD HH:mm:ss",
          "Asia/Kolkata"
        );
      } else if (bookings?.bookingDate) {
        pickupMoment = moment.parseZone(bookings.bookingDate as any);
      }
    } catch (e) {
      console.log("pickupMoment parse error:", e);
      pickupMoment = null;
    }

    const now = moment().tz("Asia/Kolkata");
    const shouldSendSms = !!(pickupMoment && pickupMoment.isValid() && pickupMoment.isAfter(now));

    console.log("pickupMoment:", pickupMoment ? pickupMoment.toISOString() : "n/a", "shouldSendSms:", shouldSendSms);

    // Fetch updated booking, user, driver
    const booking = await Booking.findByPk(bookingId);
    const user = booking ? await User.findByPk(booking.userId) : null;
    const driver = await Drivers.findByPk(driverId);

    // ✅ Vehicle details for SMS/Email should be from VehicleMaster -> Vehicle
    const vehicleMaster = await VehicleMaster.findByPk(vehicleMasterId, {
      include: [{ model: Vehicle, as: "vehicle", required: false }],
    });

    const vehicleName = vehicleMaster?.vehicle?.vehicleName ?? "";
    const vehicleNumber = vehicleMaster?.vehicleNumber ?? "";
    const vehicleModelName = vehicleMaster?.vehicleModelName ?? "";

    let formattedBookingDate = "";
    if (booking?.bookingDate && booking?.bookingTime) {
      const dateOnly = moment(booking.bookingDate).format("YYYY-MM-DD");
      formattedBookingDate = formatDateTime(new Date(`${dateOnly}T${booking.bookingTime}`));
    } else if (booking?.bookingDate) {
      formattedBookingDate = formatDateTime(new Date(booking.bookingDate));
    }

    // Email configs
    const emailConfigs = await fetchAllEmailConfs();
    const driverConfirmConf = emailConfigs.find((conf: any) => conf.emailCode === "ORDER_CONFIRMATION_DRIVER");

    try {
      if (driver?.driverEmail && driverConfirmConf) {
        const pickupLabel =
          booking?.pickupArea ||
          booking?.pickupAirport ||
          booking?.pickupStation ||
          booking?.pickupPoint ||
          "";
        await sendEmailFromTemplate(driverConfirmConf.emailCode, {
          ...(booking?.tenantId ? { tenantId: String(booking.tenantId) } : {}),
          to: driver.driverEmail,
          DriverName: driver?.driverName ?? "",
          OrderNumber: booking?.bookingCode ?? "",
          BookingDetails: `
            Pickup: ${pickupLabel}${booking?.pickupCity ? `, ${booking.pickupCity}` : ""}<br/>
            Drop: ${booking?.dropPoint ?? ""}<br/>
            BookingDate: ${formattedBookingDate}
          `,
          UserDetails: `
            Customer: ${user?.username ?? ""}<br/>
            Mobile: ${user?.mobile ?? ""}<br/>
            Email: ${user?.email ?? ""}<br/>
          `,
          VehicleDetails: `
            Vehicle: ${vehicleName}<br/>
            Vehicle No: ${vehicleNumber}<br/>
            Model: ${vehicleModelName}<br/>
          `,
        });
      }
    } catch (notifyErr) {
      console.error("Driver notification error:", notifyErr);
    }

    // ✅ SMS send
    try {
      await sendSmsNotifications({
        booking,
        user,
        driver,
        vehicle: {
          vehicleId,
          vehicleMasterId,
          vehicleName,
          vehicleNumber,
          vehicleModelName,
        },
        formattedBookingDate,
        shouldSendSms,
      });
    } catch (smsErr: any) {
      console.error("SMS send error:", smsErr);
      return res.status(500).json({ error: "Internal server error" });
    }

    return res.status(200).json({
      message: "Booking updated with new vehicle & driver. Notifications sent to driver.",
      updateBooking,
      stored: { vehicleId, vehicleMasterId },
    });
  } catch (err) {
    console.error("Update Vehicle/Driver Error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};
