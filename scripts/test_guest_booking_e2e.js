const axios = require('axios');
const mysql = require('mysql2/promise');

async function testGuestBooking() {
  console.log("=== STARTING COMPLETE GUEST BOOKING TEST ===");
  const baseUrl = "http://localhost:5000/api/public/customer";
  const testPhone = "9876543213";

  // Step 1: Request OTP
  console.log("\n1. Requesting OTP for phone:", testPhone);
  const otpReq = await axios.post(`${baseUrl}/request-otp`, { phone: testPhone });
  const sessionId = otpReq.data.sessionId;
  console.log("OTP Request Response:", otpReq.data);

  // Step 2: Query DB for generated OTP
  console.log("\n2. Querying demodb.otp for sessionId:", sessionId);
  const conn = await mysql.createConnection({ host: 'localhost', user: 'root', password: '', database: 'demodb' });
  const [rows] = await conn.execute('SELECT otp FROM otp WHERE sessionId = ? LIMIT 1', [sessionId]);
  if (!rows.length) throw new Error("OTP record not found in DB!");
  const otpCode = rows[0].otp;
  console.log("Retrieved OTP from DB:", otpCode);

  // Step 3: Verify OTP
  console.log("\n3. Verifying OTP...");
  const verifyRes = await axios.post(`${baseUrl}/verify-otp`, {
    phone: testPhone,
    otp: otpCode,
    sessionId: sessionId
  });
  console.log("Verify Response:", verifyRes.data);
  const vToken = verifyRes.data.verificationToken;

  // Step 4: Use Fleet with active Company and Package
  const fleetSlug = "trial-express-873160";
  const companyId = "3bc3e5c5-c02b-4033-b1b7-b361261456e7";
  const tenantId = "7b24c484-c460-4bf8-a15e-3f1c1bfad66b";
  const packageDataId = "a3e0bf7d-e114-4121-8dc4-5f56cc930d49";

  console.log("\n4. Selected Fleet:", fleetSlug, "TenantId:", tenantId, "CompanyId:", companyId);

  // Step 5: Submit Guest Booking
  console.log("\n5. Submitting Guest Booking...");
  const todayStr = new Date().toISOString().split('T')[0];
  const bookingPayload = {
    customerName: "Guest Passenger QA",
    customerEmail: "guest.qa@cabz.in",
    phone: testPhone,
    verificationToken: vToken,
    pickupPoint: "Anna Nagar Roundtana, Chennai",
    dropPoint: "Chennai International Airport (MAA)",
    pickupDate: todayStr,
    pickupTime: "16:30:00",
    travellersCount: 1,
    fleetSlug: fleetSlug,
    tenantId: tenantId,
    companyId: companyId,
    packageDataId: packageDataId,
    vehicleType: "SEDAN",
    estimatedDistance: 14.5,
    notes: "Automated QA Guest Booking"
  };

  const bookingRes = await axios.post(`${baseUrl}/bookings`, bookingPayload);
  console.log("Booking Response:", JSON.stringify(bookingRes.data, null, 2));
  const bookingCode = bookingRes.data.bookingCode || bookingRes.data.data?.bookingCode;
  console.log("Generated Booking Code:", bookingCode);

  // Step 6: Verify in Database
  console.log("\n6. Verifying Booking Record in demodb...");
  const [bRows] = await conn.execute(
    'SELECT bookingId, bookingCode, customerName, phone, status, tenantId, totalAmount, createdAt FROM booking WHERE bookingCode = ? LIMIT 1',
    [bookingCode]
  );
  console.log("Database Booking Record:", JSON.stringify(bRows[0], null, 2));

  // Step 7: Verify visibility in Fleet Admin Confirm Pending List
  console.log("\n7. Checking Confirm Pending List for Fleet...");
  const [pendingRows] = await conn.execute(
    'SELECT bookingId, bookingCode, customerName, status FROM booking WHERE tenantId = ? AND (status = ? OR status = ?) ORDER BY createdAt DESC LIMIT 5',
    [tenantId, 'CONFIRM_PENDING', 'PENDING']
  );
  console.log("Fleet Pending Bookings:", JSON.stringify(pendingRows, null, 2));
  const found = pendingRows.some(b => b.bookingCode === bookingCode);
  console.log("Booking found in Fleet Pending List:", found);

  await conn.end();
  console.log("\n=== GUEST BOOKING TEST RESULT: " + (found ? "PASS" : "FAIL") + " ===");
}

testGuestBooking().catch(err => {
  console.error("Test failed:", err.response?.data || err.message);
  process.exit(1);
});
