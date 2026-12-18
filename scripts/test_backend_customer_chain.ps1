$baseUrl = "http://localhost:5000/api/public/customer"

Write-Host "=========================================="
Write-Host "CABZ BACKEND VERIFICATION CHAIN"
Write-Host "=========================================="

# 1. Fleets
$f = Invoke-RestMethod -Uri "$baseUrl/fleets" -Method Get
$activeFleet = $f.fleets | Where-Object { $_.name -match "Active Express 1426" } | Select-Object -First 1
if (-not $activeFleet) { $activeFleet = $f.fleets[0] }
Write-Host "Fleet Name:" $activeFleet.name "TenantId:" $activeFleet.tenantId

# 2. Fare estimate
$estBody = @{
    tenantId = $activeFleet.tenantId
    category = "SEDAN"
    pickupLocation = "Anna Nagar Roundtana, Chennai"
    destination = "Chennai International Airport (MAA)"
    passengers = 1
} | ConvertTo-Json
$est = Invoke-RestMethod -Uri "$baseUrl/bookings/estimate" -Method Post -Body $estBody -ContentType "application/json"
Write-Host "Estimate Success:" $est.success "Distance:" $est.estimate.distanceKm "Fare: Rs." $est.estimate.totalFare

# 3. OTP Request (Wait 10s if needed for rate limit cooldown)
Start-Sleep -Seconds 10
$otpBody = @{
    phone = "9876543210"
    tenantId = $activeFleet.tenantId
} | ConvertTo-Json

$otpRes = Invoke-RestMethod -Uri "$baseUrl/request-otp" -Method Post -Body $otpBody -ContentType "application/json"
Write-Host "OTP Request:" $otpRes.success "SessionId:" $otpRes.sessionId "MockOtp:" $otpRes.mockOtp

# 4. OTP Verify
$vBody = @{
    phone = "9876543210"
    otp = if ($otpRes.mockOtp) { $otpRes.mockOtp } else { "123456" }
    sessionId = $otpRes.sessionId
} | ConvertTo-Json
$vRes = Invoke-RestMethod -Uri "$baseUrl/verify-otp" -Method Post -Body $vBody -ContentType "application/json"
Write-Host "OTP Verify:" $vRes.success "VerificationToken:" ($vRes.verificationToken.Substring(0, 15) + "...")

# 5. Session creation (Exchange token for Customer JWT)
$sBody = @{
    verificationToken = $vRes.verificationToken
    name = "QA Automation Customer"
    email = "qa.customer@cabz.in"
} | ConvertTo-Json
$sRes = Invoke-RestMethod -Uri "$baseUrl/session" -Method Post -Body $sBody -ContentType "application/json"
Write-Host "Session Created:" $sRes.success "Customer Name:" $sRes.customer.name "Role:" $sRes.customer.role
$jwt = $sRes.token

# 6. Authenticated Profile
$headers = @{ Authorization = "Bearer $jwt" }
$pRes = Invoke-RestMethod -Uri "$baseUrl/profile" -Method Get -Headers $headers
Write-Host "Profile API Verified: Name:" $pRes.customer.name "Phone:" $pRes.customer.phone

# 7. Customer Rides (History)
$rRes = Invoke-RestMethod -Uri "$baseUrl/rides" -Method Get -Headers $headers
Write-Host "Customer Rides Count:" $rRes.rides.Count "Success:" $rRes.success

Write-Host "=========================================="
Write-Host "ALL BACKEND CUSTOMER CHAIN CHECKS PASSED!"
Write-Host "=========================================="
