export interface CustomerUser {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  token?: string;
}

export interface RequestOtpPayload {
  phone: string;
  slug?: string;
}

export interface VerifyOtpPayload {
  phone: string;
  otp: string;
  sessionId: string;
  slug?: string;
}

export interface OtpResponse {
  success: boolean;
  message: string;
  sessionId?: string;
  mockOtp?: string;
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  verificationToken?: string;
  phone?: string;
}

export interface CustomerSessionResponse {
  success: boolean;
  message: string;
  token: string;
  customer: CustomerUser;
}

export interface CompanyUser {
  userId: string;
  username: string;
  email: string;
  mobile: string;
  role: string;
  companyId: string;
  tenantId: string;
  gender?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  pinCode?: string | null;
  userAddress?: string | null;
  presentAddress?: string | null;
  costCenter?: string | null;
  isManager?: boolean;
  managerId?: string | null;
  managerEmail?: string | null;
  status?: string;
}

export interface CompanyMetadata {
  companyId: string;
  companyName: string;
  companyLogo?: string | null;
  seoUrl?: string | null;
  tenantId: string;
  isManagerApprovalRequired?: boolean;
}

export interface CompanyFleetMetadata {
  tenantId: string;
  fleetName: string;
  fleetSlug?: string;
}

export interface CompanyLoginPayload {
  email: string;
  password: string;
}

export interface CompanyLoginResponse {
  success: boolean;
  message: string;
  User: CompanyUser;
  accessToken: string;
  company?: CompanyMetadata | null;
  fleet?: CompanyFleetMetadata | null;
}

export type ActivePortal = 'none' | 'public' | 'company';
