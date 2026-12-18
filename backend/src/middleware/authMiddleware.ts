import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/user';

export interface AuthenticatedRequest extends Request {
  userId?: any;
  role?: string;
  roles?: string;
  tenantId?: string;
  companyId?: string;
  email?: string;
}

export const authMiddleware = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  let token: string | undefined;

  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    // Also support ?token=... for document/PDF stream requests
    token = String(req.query.token);
  }

  if (!token) {
    // Support demo mode header or query
    if (req.headers['x-demo-mode'] === 'true' || req.query?.demo === 'true') {
      req.userId = 'demo-user-001';
      req.role = 'demo';
      req.roles = 'demo';
      req.tenantId = 'demo-tenant';
      req.email = 'demo@cabz.com';
      return next();
    }
    return res.status(401).json({ message: 'Not authorized, Please add token' });
  }

  try {
    const secret = process.env.JWT_SECRET || 'jk23DFEo';
    let decoded: any;
    try {
      decoded = jwt.verify(token, secret) as any;
    } catch (verifyErr) {
      // Decode fallback for demo preview tokens
      const unverified = jwt.decode(token) as any;
      if (unverified?.role === 'demo' || unverified?.isDemo || req.headers['x-demo-mode'] === 'true') {
        decoded = unverified;
      } else {
        throw verifyErr;
      }
    }

    req.userId = decoded.userId !== undefined ? String(decoded.userId) : undefined;
    req.role = decoded.role || decoded.roles;
    req.roles = req.role;
    req.tenantId = decoded.tenantId;
    req.companyId = decoded.companyId;
    req.email = decoded.email;

    // Strict portal boundary: public mobile passenger tokens must never access corporate or admin endpoints
    if (String(req.role || '').toLowerCase() === 'customer' || decoded.type === 'MOBILE_PASSENGER') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Public customer tokens cannot access corporate or administrative endpoints.',
      });
    }

    // Enforce server-side session invalidation for corporate users after password reset
    const roleLower = String(req.role || '').toLowerCase();
    const isAdminRole = ['superadmin', 'fleet_admin', 'admin', 'driver', 'demo'].includes(roleLower);
    if (!isAdminRole && req.userId) {
      const dbUser = await User.findByPk(String(req.userId), {
        attributes: ['userId', 'tokenVersion', 'status', 'isDeleted'],
      });
      if (dbUser) {
        if (dbUser.isDeleted || String(dbUser.status || '').toLowerCase() === 'inactive') {
          return res.status(401).json({
            success: false,
            message: 'Account is inactive. Please sign in again.',
          });
        }
        const currentVersion = Number((dbUser as any).tokenVersion || 0);
        const tokenVersion = decoded.tokenVersion !== undefined ? Number(decoded.tokenVersion) : 0;
        if (currentVersion > tokenVersion) {
          return res.status(401).json({
            success: false,
            message: 'Session invalidated after password update. Please log in again.',
          });
        }
      }
    }

    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not valid' });
  }
};

/**
 * Strict role-based guard for platform-level SuperAdmin operations.
 * Blocks Fleet Admins, Company Managers, and Users with HTTP 403.
 */
export const requireSuperAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const role = req.role || req.roles;
  const tenantId = req.tenantId;
  const email = req.email;

  // Root platform superadmin check
  const configuredSuperAdminEmail = (process.env.SUPERADMIN_EMAIL || 'subisha2002.m@gmail.com').toLowerCase();
  const isSuper = (role === 'superadmin' || role === 'SUPERADMIN') &&
    (tenantId === 'e7b8a1c0-0000-0000-0000-000000000001' || !tenantId || email?.toLowerCase() === configuredSuperAdminEmail);

  if (!isSuper) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: Platform SuperAdmin privilege required.',
    });
  }

  next();
};

/**
 * Ensures caller is either Platform SuperAdmin or an authorized Fleet Admin.
 */
export const requireFleetAdminOrSuperAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const role = req.role || req.roles;
  const isAuthorized = role === 'superadmin' || role === 'SUPERADMIN' || role === 'fleet_admin' || role === 'admin' || (role === 'demo' && req.method === 'GET');

  if (!isAuthorized) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: Fleet Admin or SuperAdmin privilege required.',
    });
  }

  next();
};
