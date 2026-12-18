export const API_ENDPOINTS = {
  // Health
  HEALTH: '/health',

  // Public Customer OTP & Booking Discovery
  SEND_OTP: '/api/public/booking/send-otp',
  VERIFY_OTP: '/api/public/booking/verify-otp',
  PUBLIC_BOOKING_PACKAGES: '/api/public/booking/packages',
  PUBLIC_BOOKING_FLEETS: '/api/public/booking/fleets',
  PUBLIC_BOOKING_FLEET_COMPANIES: (slug: string) =>
    `/api/public/booking/fleets/${encodeURIComponent(slug)}/companies`,
  PUBLIC_BOOKING_FLEET_VEHICLES: (slug: string) =>
    `/api/public/booking/fleets/${encodeURIComponent(slug)}/vehicles`,
  PUBLIC_BOOKING_CREATE: '/api/public/booking/create',
  PUBLIC_BOOKING_TRACK: '/api/public/booking/track',

  // Authenticated Public Customer Mobile Session & Rides
  CUSTOMER_SESSION: '/api/public/customer/session',
  CUSTOMER_LOGOUT: '/api/public/customer/logout',
  CUSTOMER_PROFILE: '/api/public/customer/profile',
  CUSTOMER_RIDES: '/api/public/customer/rides',
  CUSTOMER_RIDE_DETAILS: (bookingCode: string) =>
    `/api/public/customer/rides/${encodeURIComponent(bookingCode)}`,
  CUSTOMER_RIDE_TRACK: (bookingCode: string) =>
    `/api/public/customer/rides/${encodeURIComponent(bookingCode)}/track`,
  CUSTOMER_BOOKINGS: '/api/public/customer/bookings',
  VEHICLE_CATEGORIES: '/api/public/customer/vehicles/categories',
  ESTIMATE_FARE: '/api/public/customer/estimate-fare',

  // Company User Authentication & Portal APIs (aligned with UserLogin.tsx & UserInvoice.tsx)
  COMPANY_USER_LOGIN: '/api/auth/userLogin',
  COMPANY_PORTAL_LOGIN: '/api/auth/companyLogin',
  COMPANY_FORGOT_PASSWORD_SEND_OTP: '/api/auth/company-forgot-password/send-otp',
  COMPANY_FORGOT_PASSWORD_VERIFY_OTP: '/api/auth/company-forgot-password/verify-otp',
  COMPANY_FORGOT_PASSWORD_RESET: '/api/auth/company-forgot-password/reset',
  COMPANY_BY_ID: (companyId: string) =>
    `/api/company/getCompanyById/${encodeURIComponent(companyId)}`,
  CITIES_ACTIVE: '/api/city/listCity?status=0',
  VEHICLE_TYPES_ALL: '/api/vehicleType/getAllVehicleType',
  VEHICLES_BY_TYPE_WEB: (vehicleTypeId: string | number) =>
    `/api/vehicle/${vehicleTypeId}/getVehiclesByVehicleTypeForWeb`,
  PACKAGES_BY_VEHICLE_TYPE: '/api/vehicle/getPackagesByVehicleType',
  ALL_PACKAGE_DATA: '/api/packageData/getAllPackageData',
  COMPANY_USERS_BY_COMPANY: (companyId: string) =>
    `/api/user/getAllUserByCompany/${encodeURIComponent(companyId)}`,
  USER_MANAGER: (userId: string) =>
    `/api/user/getManagerByUserId/${encodeURIComponent(userId)}`,
  COMPANY_MANAGERS: (companyId: string) =>
    `/api/user/company/${encodeURIComponent(companyId)}/managers`,
  COMPANY_CREATE_BOOKING: '/api/emp/createBookingForWeb',

  // Company User Dashboard, History & Account Profile
  COMPANY_ORDER_STATS: (userId: string) =>
    `/api/invoiceRoutes/user-order-stats/${encodeURIComponent(userId)}`,
  COMPANY_ORDERS_ALL: (userId: string) =>
    `/api/order/user/${encodeURIComponent(userId)}/all`,
  COMPANY_ORDERS_PENDING: (userId: string) =>
    `/api/order/user/${encodeURIComponent(userId)}/pending`,
  COMPANY_ORDERS_PAYMENT_PENDING: (userId: string) =>
    `/api/order/user/${encodeURIComponent(userId)}/payment-pending`,
  COMPANY_ORDERS_CLOSED: (userId: string) =>
    `/api/order/user/${encodeURIComponent(userId)}/closed`,
  COMPANY_ORDERS_COMPLETED: (userId: string) =>
    `/api/order/user/${encodeURIComponent(userId)}/payment-completed`,
  COMPANY_USER_PROFILE: (userId: string) =>
    `/api/user/${encodeURIComponent(userId)}`,
  COMPANY_USER_UPDATE: (userId: string) =>
    `/api/user/updateUser/${encodeURIComponent(userId)}`,
};
