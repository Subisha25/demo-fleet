$baseUrl = "http://localhost:5000/api/public/customer"
$testPhone = "9840198765"

Write-Host "--- 1. Send OTP ---"
$bodyOtp = @{ phone = $testPhone } | ConvertTo-Json
$otpRes = Invoke-RestMethod -Uri "$baseUrl/send-otp" -Method Post -Body $bodyOtp -ContentType "application/json"

$mysqlCmd = "SELECT otp FROM otp WHERE sessionId = '$($otpRes.sessionId)' LIMIT 1;"
$raw = & "C:\Program Files\MySQL\MySQL Workbench 8.0 CE\mysql.exe" -u root demodb --skip-column-names -e $mysqlCmd
$otpCode = $raw.Trim()
Write-Host "Session: $($otpRes.sessionId) | OTP: $otpCode"

Write-Host "--- 2. Verify OTP ---"
$bodyVerify = @{
    phone = $testPhone
    otp = $otpCode
    sessionId = $otpRes.sessionId
} | ConvertTo-Json
$verifyRes = Invoke-RestMethod -Uri "$baseUrl/verify-otp" -Method Post -Body $bodyVerify -ContentType "application/json"
$verificationToken = $verifyRes.verificationToken
Write-Host "Verification Token: $verificationToken"

Write-Host "--- 3. Create Customer Session ---"
$bodySession = @{
    verificationToken = $verificationToken
    name = "Karthik Subramanian"
    email = "karthik.subramanian@gmail.com"
} | ConvertTo-Json
$sessionRes = Invoke-RestMethod -Uri "$baseUrl/session" -Method Post -Body $bodySession -ContentType "application/json"
$customerToken = $sessionRes.token
Write-Host "Customer Token Generated"

Write-Host "--- 4. Waiting 31s for OTP Cooldown before Booking Token ---"
Start-Sleep -Seconds 31

Write-Host "--- 5. Request Verification Token for Booking Submission ---"
$otpRes2 = Invoke-RestMethod -Uri "$baseUrl/send-otp" -Method Post -Body $bodyOtp -ContentType "application/json"
$raw2 = & "C:\Program Files\MySQL\MySQL Workbench 8.0 CE\mysql.exe" -u root demodb --skip-column-names -e "SELECT otp FROM otp WHERE sessionId = '$($otpRes2.sessionId)' LIMIT 1;"
$otpCode2 = $raw2.Trim()
$verifyRes2 = Invoke-RestMethod -Uri "$baseUrl/verify-otp" -Method Post -Body (@{ phone = $testPhone; otp = $otpCode2; sessionId = $otpRes2.sessionId } | ConvertTo-Json) -ContentType "application/json"
$bookingToken = $verifyRes2.verificationToken
Write-Host "Booking Verification Token: $bookingToken"

Write-Host "--- 6. Submit Customer Booking ---"
$todayStr = (Get-Date).ToString("yyyy-MM-dd")
$bookingPayload = @{
    customerName = "Karthik Subramanian"
    customerEmail = "karthik.subramanian@gmail.com"
    phone = $testPhone
    verificationToken = $bookingToken
    pickupPoint = "Anna Nagar Roundtana, Chennai"
    dropPoint = "Chennai Central Railway Station"
    pickupDate = $todayStr
    pickupTime = "15:00:00"
    travellersCount = 2
    fleetSlug = "trial-express-085673"
    companyId = "49657dcd-7691-48f5-b66d-92b75983cf58"
    vehicleType = "Sedan"
    estimatedDistance = 14.5
    notes = "Customer Mobile App Test Booking"
} | ConvertTo-Json

$headers = @{ Authorization = "Bearer $customerToken" }
$bookingRes = Invoke-RestMethod -Uri "$baseUrl/bookings" -Method Post -Body $bookingPayload -ContentType "application/json" -Headers $headers
Write-Host "Booking Result: $($bookingRes | ConvertTo-Json -Compress)"

$bookingCode = $bookingRes.bookingCode

Write-Host "--- 7. Verify Ride in Customer Ride History ---"
$ridesRes = Invoke-RestMethod -Uri "$baseUrl/rides" -Method Get -Headers $headers
Write-Host "Customer Rides Found: $($ridesRes.count)"
$myRide = $ridesRes.rides | Where-Object { $_.bookingCode -eq $bookingCode }
Write-Host "Found Booking: $($myRide.bookingCode) | Status: $($myRide.status) | Fare: ₹$($myRide.fareAmount) | Fleet: $($myRide.fleetName)"

Write-Host "--- 8. Verify Ride Details Endpoint ---"
$detailsRes = Invoke-RestMethod -Uri "$baseUrl/rides/$bookingCode" -Method Get -Headers $headers
Write-Host "Ride Details: Code=$($detailsRes.booking.bookingCode), Pickup=$($detailsRes.booking.pickupAddress), Drop=$($detailsRes.booking.dropoffAddress), Rate=₹$($detailsRes.booking.ratePerKm)/km"

Write-Host "--- 9. Verify Customer Tracking Endpoint ---"
$trackRes = Invoke-RestMethod -Uri "$baseUrl/rides/$bookingCode/track" -Method Get -Headers $headers
Write-Host "Tracking: Status=$($trackRes.status) ($($trackRes.statusLabel)), LocationAvailable=$($trackRes.tracking.locationAvailable)"
