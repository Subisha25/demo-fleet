import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface CustomerAuthenticatedRequest extends Request {
  customerId?: string;
  customerPhone?: string;
  customerName?: string;
  customerEmail?: string;
  role?: string;
  isCustomer?: boolean;
}

const JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || process.env.JWT_SECRET || 'jk23DFEo';

/**
 * Strict Customer Authentication Middleware
 * Validates that the caller holds a valid Customer JWT (role: 'customer').
 * Rejects administrative / staff tokens with HTTP 403 to prevent privilege confusion.
 */
export const customerAuthMiddleware = (
  req: CustomerAuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  let token: string | undefined;

  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'AUTH_REQUIRED',
      message: 'Authentication required. Please provide a valid customer token.',
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;

    // Strict boundary: Only allow tokens with role === 'customer' or type === 'MOBILE_PASSENGER'
    if (decoded.role !== 'customer' && decoded.type !== 'MOBILE_PASSENGER') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN_STAFF_TOKEN',
        message: 'Forbidden: Customer access token required.',
      });
    }

    req.customerId = decoded.customerId || decoded.id;
    req.customerPhone = decoded.phone;
    req.customerName = decoded.name;
    req.customerEmail = decoded.email;
    req.role = 'customer';
    req.isCustomer = true;

    if (!req.customerPhone) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN_CLAIMS',
        message: 'Invalid customer token: verified phone number is missing.',
      });
    }

    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Customer session has expired. Please log in again with OTP.',
      });
    }
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Invalid customer token.',
    });
  }
};

/**
 * Optional Customer Auth: Populates customer info if token is valid, but allows guest access.
 */
export const optionalCustomerAuthMiddleware = (
  req: CustomerAuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  let token: string | undefined;

  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded.role === 'customer' || decoded.type === 'MOBILE_PASSENGER') {
      req.customerId = decoded.customerId || decoded.id;
      req.customerPhone = decoded.phone;
      req.customerName = decoded.name;
      req.customerEmail = decoded.email;
      req.role = 'customer';
      req.isCustomer = true;
    }
  } catch {
    // Continue as guest if token is invalid or expired
  }

  next();
};
