import express from 'express';
import cors from "cors";
import { authMiddleware } from './middleware/authMiddleware';
import { tenantMiddleware } from './middleware/tenantMiddleware';
import authRoutes from './routes/authRoutes';
import tenantRoutes from './routes/tenantRoutes';
import empRoutes from './routes/empRoutes';
import userRoutes from './routes/userRoutes';
import vendorRoutes from './routes/vendorRoutes';
import driverRoutes from './routes/driverRoutes';
import locationRoutes from './routes/locationRoutes';

import vehicleRoutes from './routes/vehicleRoutes';
import vehicleTypeRoutes from './routes/vehicleTypeRoutes';

import fs from 'fs';
import ownerRoutes from './routes/ownerRoutes';
import orderRoutes from './routes/bookingRoutes';

import pickupCityRoutes from './routes/pickupCityRoutes';
import pickupAreaRoutes from './routes/pickupAreaRoutes';

import companyRoutes from './routes/companyRoutes';
import vehicleMasterRoute from './routes/vehicleMasterRoutes';

import appCreateBookingRoutes from './appRoutes/appCreateBookingRoutes';
import appRoutes from './appRoutes/appLoginRoutes';
import appInvoiceRoutes from './appRoutes/appInvoiceRoutes'


import path from 'path';

import paymentModeRoutes from './routes/paymentmodeRoutes';
import globalSearchRoutes from './routes/globalSearchRoutes';
import packageRoutes from './routes/packageRoutes';
import packageDataRoutes from './routes/packageDataRoutes'
import configurationRoutes  from './routes/configurationRoutes'
import userFilterRoutes from "./routes/userFilterRoutes";
import closePendingRoutes from "./routes/closependingRoutes";
import invoiceRoutes from "./routes/invoiceRoutes";
import emailConfRoutes from "./routes/emailConfRoutes";
import smsTemplateRoutes from "./routes/smsTemplateRoutes";
import smsConfigRoutes from "./routes/smsConfigRoutes";
import paymentRoutes from "./routes/paymentRoutes";
import redirectRoute from './routes/redirectRoute';
import onCallRoutes from './routes/onCallRoutes';

import downloadPdf from './routes/downloadPdf';
import publicBookingRoutes from './routes/publicBookingRoutes';
import customerPublicRoutes from './routes/customerPublicRoutes';
import { requireSubscriptionAccess } from './middleware/subscriptionGuard';
import { demoGuard } from './middleware/demoGuard';

import config from "../src/config/config"; 


const app = express();

app.use(express.json({
  limit: "5000mb"
}));

app.use(express.urlencoded({
  limit: "5000mb",
  extended: true,
  parameterLimit: 1000000
}));
// app.use(express.json());
// app.use(express.urlencoded({ extended: true }));
app.use('/', redirectRoute);
 const BASE_URL = config.baseurl.apibaseurl;
 console.log("url ap ",BASE_URL);
// Sensitive uploads locked down: only public subdirectories (/uploads/vehicleImg, /uploads/companyLogo) are served publicly below

 const vehiclePath = path.join(__dirname, '..', 'uploads', 'vehicleImg');
console.log("Vehicle Static Path:", vehiclePath); // <-
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    // Dynamically allow requesting origin with credentials
    return callback(null, true);
  },
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  credentials: true,
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Tenant-ID",
    "x-tenant-id",
    "X-Selected-Tenant-ID",
    "x-selected-tenant-id",
    "X-Inspection-Mode",
    "x-inspection-mode",
    "X-Demo-Mode",
    "x-demo-mode",
    "X-Demo-View",
    "x-demo-view"
  ],
  exposedHeaders: ["X-Tenant-ID", "X-Inspection-Mode"]
}));

// Multi-tenant context resolution
app.use(tenantMiddleware);
// Demo View read-only guard: prevents all create/update/delete operations in demo mode
app.use(demoGuard);

app.use('/uploads/vehicleImg', express.static(path.join(process.cwd(), 'uploads', 'vehicleImg')));
// Protected: Signatures require authentication (Bearer token or ?token=)
app.use('/uploads/signature', authMiddleware, express.static(path.join(process.cwd(), 'uploads', 'signature')));
app.use('/uploads/companyLogo', express.static(path.join(process.cwd(), 'uploads', 'companyLogo'))); 
app.use('/uploads/fleetLogo', express.static(path.join(process.cwd(), 'uploads', 'fleetLogo'))); 
app.use('/uploads/profileImg', express.static(path.join(process.cwd(), 'uploads', 'profileImg'))); 

app.use('/api/public/customer', customerPublicRoutes);
app.use('/api/public/booking', publicBookingRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/subscriptions', tenantRoutes);
app.use('/api/public', tenantRoutes);
app.use('/api/admin', tenantRoutes);
app.use('/api', tenantRoutes);
app.use('/api/emp', requireSubscriptionAccess, empRoutes);
app.use('/api/user', requireSubscriptionAccess, userRoutes);
app.use('/api/vendor', requireSubscriptionAccess, vendorRoutes);
app.use('/api/driver', requireSubscriptionAccess, driverRoutes);
app.use('/api/location', requireSubscriptionAccess, locationRoutes);

app.use('/api/vehicle', requireSubscriptionAccess, vehicleRoutes);
app.use('/api/vehicleType', requireSubscriptionAccess, vehicleTypeRoutes);
app.use('/api/owner', requireSubscriptionAccess, ownerRoutes);
app.use('/api/order', requireSubscriptionAccess, orderRoutes);


app.use('/api/city', requireSubscriptionAccess, pickupCityRoutes);
app.use('/api/area', requireSubscriptionAccess, pickupAreaRoutes);

app.use('/api/company', requireSubscriptionAccess, companyRoutes);


// app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/vehicleMaster', requireSubscriptionAccess, vehicleMasterRoute);

app.use('/app/appCreateBookingRoutes', requireSubscriptionAccess, appCreateBookingRoutes);
app.use('/app/appRoutes', requireSubscriptionAccess, appRoutes);

app.use(
  '/oncallinvoice',
  authMiddleware,
  express.static(
    path.join(process.cwd(), 'uploads', 'oncallinvoice'),
    {
      setHeaders: (res, filePath) => {

        if (filePath.endsWith('.pdf')) {

          res.setHeader(
            'Content-Type',
            'application/pdf'
          );

          res.setHeader(
            'Content-Disposition',
            'inline'
          );

        }

        if (
          filePath.endsWith('.html') ||
          filePath.endsWith('.htm')
        ) {

          res.setHeader(
            'Content-Type',
            'text/html'
          );

        }

      }
    }
  )
);

app.use(
  '/invoices',
  authMiddleware,
  express.static(
    path.join(process.cwd(), 'uploads', 'invoices')
  )
);

app.use('/app/appInvoiceRoutes',appInvoiceRoutes);

app.use('/api/paymentmode', requireSubscriptionAccess, paymentModeRoutes);
app.use('/api', globalSearchRoutes);
app.use('/api/package', requireSubscriptionAccess, packageRoutes);
app.use('/api/packageData', requireSubscriptionAccess, packageDataRoutes);
app.use('/api/config', configurationRoutes);
app.use('/api/filter', userFilterRoutes);
app.use('/api/closePendingOrder', requireSubscriptionAccess, closePendingRoutes);
app.use('/api/invoiceRoutes', requireSubscriptionAccess, invoiceRoutes);

app.use('/api/downloadPdf',downloadPdf );

app.use('/api/emailConfRoutes',emailConfRoutes );
app.use('/api/smsTemplateRoutes', smsTemplateRoutes);
app.use('/api/sms/config', smsConfigRoutes);
app.use('/api/tenants/sms-config', smsConfigRoutes);
app.use('/api/sms', smsTemplateRoutes);

app.use('/api/paymentRoutes',paymentRoutes);
app.use('/api/oncallinvoice',onCallRoutes);
// Short redirect route for SMS short codes

export default app;
