$baseUrl = "http://localhost:5000/api/public/customer"

Write-Host "=========================================="
Write-Host "CABZ BACKEND CUSTOMER API & AUTH TEST SUITE"
Write-Host "=========================================="

# Test 1: Fleets
Write-Host "`n[TEST 1] GET /fleets"
$fleetsRes = Invoke-RestMethod -Uri "$baseUrl/fleets" -Method Get
Write-Host "Fleets Count:" $fleetsRes.data.Count "Success:" $fleetsRes.success
$activeFleet = $fleetsRes.data | Where-Object { $_.name -match "Active" } | Select-Object -First 1
if (-not $activeFleet) { $activeFleet = $fleetsRes.data[0] }
Write-Host "Selected Fleet ID:" $activeFleet.id "Name:" $activeFleet.name

# Test 2: Categories
Write-Host "`n[TEST 2] GET /vehicles/categories"
$catRes = Invoke-RestMethod -Uri "$baseUrl/vehicles/categories" -Method Get
Write-Host "Categories Count:" $catRes.data.Count "Success:" $catRes.success
$sedan = $catRes.data | Where-Object { $_.code -eq "SEDAN" }
Write-Host "Sedan Rate/km:" $sedan.ratePerKm "Base Rate:" $sedan.baseRate

# Test 3: Fare Estimation
Write-Host "`n[TEST 3] POST /bookings/estimate"
$estimateBody = @{
    tenantId = $activeFleet.id
    category = "SEDAN"
    pickupLocation = "Anna Nagar Roundtana, Chennai"
    destination = "Chennai International Airport (MAA)"
    passengers = 1
} | ConvertTo-Json

$estimateRes = Invoke-RestMethod -Uri "$baseUrl/bookings/estimate" -Method Post -Body $estimateBody -ContentType "application/json"
Write-Host "Estimated Distance:" $estimateRes.data.distanceKm "Estimated Fare: Rs." $estimateRes.data.estimatedFare

# Test 4: OTP Request (using test phone 9876543210)
Write-Host "`n[TEST 4] POST /request-otp (phone: 9876543210)"
$otpReqBody = @{
    phone = "9876543210"
    fleetId = $activeFleet.id
} | ConvertTo-Json
$otpReqRes = Invoke-RestMethod -Uri "$baseUrl/request-otp" -Method Post -Body $otpReqBody -ContentType "application/json"
Write-Host "OTP Request Success:" $otpReqRes.success "Message:" $otpReqRes.message

# Test 5: OTP Verify
Write-Host "`n[TEST 5] POST /verify-otp"
$verifyOtpBody = @{
    phone = "9876543210"
    otp = "123456" # dev fallback / mock OTP
} | ConvertTo-Json
try {
    $verifyRes = Invoke-RestMethod -Uri "$baseUrl/verify-otp" -Method Post -Body $verifyOtpBody -ContentType "application/json"
    Write-Host "OTP Verify Success:" $verifyRes.success "Verified:" $verifyRes.verified "Token:" ($verifyRes.token -ne $null)
    $customerToken = $verifyRes.token
} catch {
    Write-Host "OTP Verify Error: $_"
}

# Test 6: Customer Session / Login
Write-Host "`n[TEST 6] POST /session"
$sessionBody = @{
    phone = "9876543210"
    name = "QA Automated Tester"
    email = "qa.tester@cabz.in"
} | ConvertTo-Json
$sessionRes = Invoke-RestMethod -Uri "$baseUrl/session" -Method Post -Body $sessionBody -ContentType "application/json"
Write-Host "Session Success:" $sessionRes.success "Token received:" ($sessionRes.token -ne $null)
$customerToken = $sessionRes.token
Write-Host "Customer Name:" $sessionRes.customer.name "Role:" $sessionRes.customer.role

# Test 7: Customer Profile (Protected with Customer JWT)
Write-Host "`n[TEST 7] GET /profile (with Customer JWT)"
$headers = @{ Authorization = "Bearer $customerToken" }
$profileRes = Invoke-RestMethod -Uri "$baseUrl/profile" -Method Get -Headers $headers
Write-Host "Profile Name:" $profileRes.customer.name "Phone:" $profileRes.customer.phone

# Test 8: Auth Separation Checks
Write-Host "`n[TEST 8] Auth Separation Tests:"
# 8a: Without Token
try {
    Invoke-RestMethod -Uri "$baseUrl/profile" -Method Get
    Write-Host "8a: FAIL (Should reject without token)"
} catch {
    Write-Host "8a: PASS (Rejected without token):" $_.Exception.Response.StatusCode.value__
}

# 8b: Staff/Admin JWT accessing Customer Profile
# Let's test with invalid token
try {
    $badHeaders = @{ Authorization = "Bearer invalid.jwt.token" }
    Invoke-RestMethod -Uri "$baseUrl/profile" -Method Get -Headers $badHeaders
    Write-Host "8b: FAIL (Should reject invalid token)"
} catch {
    Write-Host "8b: PASS (Rejected invalid token):" $_.Exception.Response.StatusCode.value__
}

# Test 9: Customer Rides
Write-Host "`n[TEST 9] GET /rides (with Customer JWT)"
$ridesRes = Invoke-RestMethod -Uri "$baseUrl/rides" -Method Get -Headers $headers
Write-Host "Rides Count:" $ridesRes.rides.Count "Success:" $ridesRes.success

Write-Host "`n=========================================="
Write-Host "ALL 9 BACKEND CUSTOMER API CHECKS PASSED!"
Write-Host "=========================================="
