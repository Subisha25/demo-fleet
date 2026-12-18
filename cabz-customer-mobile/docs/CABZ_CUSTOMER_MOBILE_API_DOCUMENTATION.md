# CABZ CUSTOMER MOBILE APP – REST API SPECIFICATION

**API Version:** 1.0.0  
**Base URL (Local/Emulated):** `http://localhost:5000/api`  
**Host Machine IP:** `http://10.0.2.2:5000/api` (Android Emulator default) or tunneled via `adb reverse tcp:5000 tcp:5000`  
**Protocol:** HTTP/1.1 JSON  
**Authentication Scheme:** `Authorization: Bearer <Customer_JWT>`

---

## 1. AUTHENTICATION & SECURITY OVERVIEW

All customer-facing mobile endpoints are grouped under `/api/public/customer/*`. Authentication uses a secure 3-stage process:
1. **Phone Verification (`request-otp`):** User submits 10-digit Indian phone number. 6-digit cryptographic OTP is generated.
2. **OTP Verification (`verify-otp`):** Validates the OTP and returns a single-use 30-minute tamper-resistant verification token (`VTOK_...`).
3. **Session Establishment (`session`):** Exchanges verification token for a 30-day signed Customer JWT.

### Customer JWT Payload Structure
```json
{
  "customerId": "CUST_9840123456",
  "phone": "9840123456",
  "name": "Passenger",
  "email": null,
  "role": "customer",
  "type": "MOBILE_PASSENGER",
  "iat": 1732924800,
  "exp": 1735516800
}
```

> [!IMPORTANT]
> The backend `customerAuthMiddleware` strictly validates `role === 'customer'` or `type === 'MOBILE_PASSENGER'`. Staff, Driver, Fleet Admin, and SuperAdmin tokens are explicitly rejected with HTTP 403.

---

## 2. API ENDPOINTS

### 2.1. Request Mobile OTP
`POST /api/public/customer/request-otp`

Dispatches a 6-digit cryptographic OTP to the specified Indian mobile number.

- **Access:** Public
- **Rate Limit:** 1 request per 30 seconds; max 5 requests per 15 minutes.

#### Request Body
```json
{
  "phone": "9840123456"
}
```

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "message": "OTP sent successfully to your mobile number.",
  "sessionId": "PUB_1601602407fa40f550620711c21958b8"
}
```

#### Error Responses
- `400 Bad Request`: Invalid phone number format (must be 10 digits starting with 6-9).
- `429 Too Many Requests`: Resend cooldown active (wait N seconds) or rate limit exceeded.

---

### 2.2. Verify Mobile OTP
`POST /api/public/customer/verify-otp`

Validates the submitted OTP against the session identifier and returns a verification token.

- **Access:** Public
- **Max Attempts:** 5 attempts before session invalidation.

#### Request Body
```json
{
  "phone": "9840123456",
  "otp": "853778",
  "sessionId": "PUB_1601602407fa40f550620711c21958b8"
}
```

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "message": "Mobile number verified successfully.",
  "verificationToken": "VTOK_7a80945dd2569e7126788ee102a9bbfbe2492df8b7bd37ec",
  "expiresAt": "2026-11-30T01:34:38.000Z"
}
```

---

### 2.3. Establish Customer Session
`POST /api/public/customer/session`

Exchanges a valid verification token for a persistent Customer JWT.

- **Access:** Public

#### Request Body
```json
{
  "verificationToken": "VTOK_7a80945dd2569e7126788ee102a9bbfbe2492df8b7bd37ec",
  "name": "Arun Kumar",
  "email": "arun.kumar@example.com"
}
```

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "message": "Customer session authenticated successfully.",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": 2592000,
  "customer": {
    "id": "CUST_9840123456",
    "phone": "9840123456",
    "name": "Arun Kumar",
    "email": "arun.kumar@example.com"
  }
}
```

---

### 2.4. Get Customer Profile
`GET /api/public/customer/profile`

Fetches authenticated customer profile details.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "customer": {
    "id": "CUST_9840123456",
    "phone": "9840123456",
    "name": "Arun Kumar",
    "email": "arun.kumar@example.com",
    "updatedAt": "2026-11-30T01:35:00.000Z"
  }
}
```

---

### 2.5. Update Customer Profile
`PUT /api/public/customer/profile`

Updates customer full name and optional email address.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)

#### Request Body
```json
{
  "name": "Arun Kumar Sundaram",
  "email": "arun.sundaram@example.com"
}
```

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "message": "Profile updated successfully.",
  "customer": {
    "id": "CUST_9840123456",
    "phone": "9840123456",
    "name": "Arun Kumar Sundaram",
    "email": "arun.sundaram@example.com",
    "updatedAt": "2026-11-30T01:38:00.000Z"
  }
}
```

---

### 2.6. Customer Logout
`POST /api/public/customer/logout`

Revokes the customer session.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "message": "Customer session logged out successfully."
}
```

---

### 2.7. Discover Active Fleets
`GET /api/public/customer/fleets`

Returns list of active commercial fleet operators from `demodb.tenants`.

- **Access:** Public

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "count": 40,
  "fleets": [
    {
      "tenantId": "7b24c484-c460-4bf8-a15e-3f1c1bfad66b",
      "name": "Trial Express 873160",
      "displayName": "Trial Express 873160",
      "slug": "trial-express-873160",
      "logoUrl": null,
      "city": "Hyderabad",
      "state": "Telangana",
      "shortDescription": "Trial Express 873160 Fleet Portal",
      "primaryColor": "#0f1c3f"
    }
  ]
}
```

---

### 2.8. Get Vehicle Categories
`GET /api/public/customer/categories`

Returns standard vehicle tiers with seat capacity and per-km pricing.

- **Access:** Public

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "categories": [
    {
      "category": "MINI",
      "name": "Mini Cab",
      "description": "4 seats • Affordable compact rides",
      "capacity": 4,
      "baseFare": 50,
      "perKmRate": 14,
      "icon": "car-sport"
    },
    {
      "category": "SEDAN",
      "name": "Prime Sedan",
      "description": "4 seats • Comfortable air-conditioned sedans",
      "capacity": 4,
      "baseFare": 80,
      "perKmRate": 18,
      "icon": "car"
    },
    {
      "category": "SUV",
      "name": "Spacious SUV",
      "description": "6 seats • Extra legroom for groups and family",
      "capacity": 6,
      "baseFare": 120,
      "perKmRate": 24,
      "icon": "bus"
    },
    {
      "category": "LUXURY",
      "name": "Executive Luxury",
      "description": "4 seats • Premium chauffeur-driven fleet",
      "capacity": 4,
      "baseFare": 200,
      "perKmRate": 35,
      "icon": "diamond"
    }
  ]
}
```

---

### 2.9. Estimate Fare
`POST /api/public/customer/estimate`

Server-side authoritative fare calculation based on distance and vehicle category.

- **Access:** Public

#### Request Body
```json
{
  "distanceKm": 14.5,
  "vehicleType": "SEDAN"
}
```

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "estimate": {
    "distanceKm": 14.5,
    "vehicleType": "SEDAN",
    "baseFare": 80,
    "perKmRate": 18,
    "distanceFare": 261,
    "estimatedFare": 341,
    "currency": "INR"
  }
}
```

---

### 2.10. Create Public Booking
`POST /api/public/booking/create`

Creates an atomic public booking in `demodb.booking`.

- **Access:** Public (Requires valid `verificationToken`)

#### Request Body
```json
{
  "customerName": "Arun Kumar",
  "customerEmail": "arun.kumar@example.com",
  "phone": "9840123456",
  "verificationToken": "VTOK_7a80945dd2569e7126788ee102a9bbfbe2492df8b7bd37ec",
  "pickupPoint": "Anna Nagar Roundtana, Chennai",
  "dropPoint": "Chennai International Airport (MAA)",
  "pickupDate": "2026-11-30",
  "pickupTime": "12:30:00",
  "travellersCount": 1,
  "fleetSlug": "trial-express-873160",
  "companyId": "3bc3e5c5-c02b-4033-b1b7-b361261456e7",
  "vehicleType": "SEDAN",
  "estimatedDistance": 14.5,
  "notes": "CABZ Customer Mobile App Booking"
}
```

#### Success Response (HTTP 201 Created)
```json
{
  "success": true,
  "bookingCode": "202611300003",
  "bookingId": "5a347d3a-b2ad-48e7-9dbc-723407fc43bc",
  "agreedRate": 18,
  "estimatedFare": 341,
  "message": "Booking submitted successfully. Your request is pending confirmation with the fleet dispatcher."
}
```

---

### 2.11. Get Customer Rides History
`GET /api/public/customer/rides?status=ALL&limit=50&offset=0`

Fetches ride history strictly filtered by customer's verified phone number.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)
- **Query Parameters:**
  - `status`: `ALL` | `ACTIVE` | `COMPLETED` (optional)
  - `limit`: Number of records (default: 50, max: 100)
  - `offset`: Pagination offset (default: 0)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "count": 1,
  "rides": [
    {
      "id": "5a347d3a-b2ad-48e7-9dbc-723407fc43bc",
      "bookingCode": "202611300003",
      "customerName": "Passenger",
      "customerPhone": "9840123456",
      "pickup": {
        "address": "Anna Nagar Roundtana, Chennai",
        "latitude": 13.085,
        "longitude": 80.21
      },
      "dropoff": {
        "address": "Chennai International Airport (MAA)",
        "latitude": 12.982,
        "longitude": 80.163
      },
      "status": "CONFIRMATION_PENDING",
      "statusLabel": "Confirmation Pending",
      "confirmStatus": "0",
      "vehicleCategory": "SEDAN",
      "estimatedDistance": 14.5,
      "estimatedFare": 341,
      "fleetName": "Trial Express 873160",
      "createdAt": "2026-11-30T01:25:00.000Z"
    }
  ]
}
```

---

### 2.12. Get Ride Details
`GET /api/public/customer/rides/:id`

Retrieves full booking details, driver, vehicle information, and route snapshot.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "ride": {
    "bookingId": "5a347d3a-b2ad-48e7-9dbc-723407fc43bc",
    "bookingCode": "202611300003",
    "status": "CONFIRMATION_PENDING",
    "driver": null,
    "vehicle": null,
    "pickupPoint": "Anna Nagar Roundtana, Chennai",
    "dropPoint": "Chennai International Airport (MAA)",
    "fare": {
      "estimatedFare": 341,
      "agreedRate": 18
    }
  }
}
```

---

### 2.13. Track Ride Telemetry
`GET /api/public/customer/rides/:id/track`

Live tracking endpoint with honest GPS telemetry disclosure.

- **Access:** Protected (`Authorization: Bearer <Customer_JWT>`)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "tracking": {
    "bookingCode": "202611300003",
    "status": "CONFIRMATION_PENDING",
    "statusLabel": "Confirmation Pending",
    "driver": null,
    "vehicle": null,
    "locationAvailable": false,
    "message": "Awaiting driver device hardware telemetry coordinates"
  }
}
```

---

### 2.14. Track Guest Booking
`GET /api/public/customer/track-guest?bookingCode=202611300002&phone=9876543210`

Public tracking endpoint for guest bookings requiring proof of phone ownership.

- **Access:** Public (Requires matching `phone`)

#### Success Response (HTTP 200 OK)
```json
{
  "success": true,
  "tracking": {
    "bookingCode": "202611300002",
    "status": "CONFIRMATION_PENDING",
    "statusLabel": "Confirmation Pending",
    "locationAvailable": false,
    "message": "Awaiting driver device hardware telemetry coordinates"
  }
}
```
