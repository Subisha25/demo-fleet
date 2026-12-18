import { Request, Response, NextFunction } from 'express';
import { getTenantContext, ROOT_TENANT_ID } from '../context/tenantContext';
import { Tenant } from '../models/tenant';
import { TenantSubscription } from '../models/tenantSubscription';
import { SubscriptionInvoice } from '../models/subscriptionInvoice';
import { TrialExtensionRequest } from '../models/trialExtensionRequest';
import { PLAN_CATALOG, getOrCreateSubscription } from '../services/quotaService';
import { evaluateTrialExtensionCycleState, TrialExtensionUiStatus } from '../services/trialExtensionService';
import config from '../config/config';

export interface SubscriptionLockEvaluation {
  isLocked: boolean;
  lockReason: 'NONE' | 'PAYMENT_PENDING' | 'EXPIRED' | 'SUSPENDED' | 'TRIAL_EXPIRED';
  subscriptionStatus: string;
  tenantId?: string;
  tenantName?: string;
  policyMinDays?: number;
  policyMaxDays?: number;
  planTier: 'BASIC' | 'PRO' | 'ENTERPRISE' | 'FREE_TRIAL' | null;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  payableAmount: number;
  baseAmount: number;
  taxAmount: number;
  currency: string;
  periodEnd?: Date | null;
  message: string;
  availablePlans?: Array<{
    planTier: string;
    name: string;
    priceMonthlyINR: number;
    priceAnnualINR: number;
    gstPercent: number;
  }>;
  trialDetails?: {
    trialStatus: string;
    tenantName?: string;
    currentPlan?: string;
    canRequestTrialExtension?: boolean;
    extensionUiStatus?: TrialExtensionUiStatus;
    policyBlockedReason?: string | null;
    approvedCyclesCount?: number;
    maxExtensionCycles?: number;
    policyMinDays?: number;
    policyMaxDays?: number;
    originalTrialDays: number;
    extendedTrialDays: number;
    totalTrialDays: number;
    trialStartDate?: Date | null;
    originalTrialExpiry?: Date | null;
    currentTrialExpiry?: Date | null;
    remainingDays: number;
    remainingMs: number;
    trialExtensionHistory?: any[];
    latestExtensionRequest?: any;
    pendingExtensionRequest?: any;
    rejectedExtensionRequest?: any;
    approvedExtensionRequest?: any;
    isDemo?: boolean;
  };
}

/**
 * Authoritative evaluation of a tenant's subscription lock status.
 * Evaluates:
 * Case A — Active & Paid & Within Validity: Unlocked
 * Case B — Active 7-Day Free Trial (TRIALING and within trial period): Unlocked
 * Case C — Free Trial Expired (TRIALING and past trial period): Locked
 * Case D — Subscription Expired (PAST_DUE or past periodEnd): Locked
 * Case E — Suspended / Cancelled: Locked
 */
export async function evaluateTenantSubscriptionLock(
  tenantId: string,
  isPlatformSuperAdmin = false
): Promise<SubscriptionLockEvaluation> {
  // Demo preview session is always non-locked in preview mode
  if (tenantId === 'demo-tenant') {
    return {
      isLocked: false,
      lockReason: 'NONE',
      subscriptionStatus: 'DEMO_PREVIEW',
      planTier: 'PRO',
      billingCycle: 'MONTHLY',
      payableAmount: 0,
      baseAmount: 0,
      taxAmount: 0,
      currency: 'INR',
      periodEnd: null,
      message: 'Demo preview mode is active.',
      trialDetails: {
        trialStatus: 'DEMO_PREVIEW',
        originalTrialDays: 7,
        extendedTrialDays: 0,
        totalTrialDays: 7,
        remainingDays: 7,
        remainingMs: 7 * 24 * 60 * 60 * 1000,
        isDemo: true,
      },
    };
  }

  // SuperAdmin and ROOT platform tenant are NEVER locked
  if (isPlatformSuperAdmin || tenantId === ROOT_TENANT_ID) {
    return {
      isLocked: false,
      lockReason: 'NONE',
      subscriptionStatus: 'ACTIVE',
      planTier: 'ENTERPRISE',
      billingCycle: 'ANNUAL',
      payableAmount: 0,
      baseAmount: 0,
      taxAmount: 0,
      currency: 'INR',
      periodEnd: null,
      message: 'Platform administrator has unrestricted access.',
    };
  }

  const [sub, tenant, paidInvoice, tenantExtensionRequests] = await Promise.all([
    getOrCreateSubscription(tenantId),
    Tenant.findByPk(tenantId, { attributes: ['tenantId', 'name', 'displayName', 'status'] }),
    SubscriptionInvoice.findOne({ where: { tenantId, paymentStatus: 'PAID' } }),
    TrialExtensionRequest.findAll({ where: { tenantId }, order: [['requestedAt', 'DESC']], limit: 20 }).catch(() => []),
  ]);

  const tenantName = tenant?.displayName || tenant?.name || 'Fleet Operator';
  const now = new Date();
  const cycleState = evaluateTrialExtensionCycleState(tenantExtensionRequests, sub, now);
  const latestExtensionRequest = cycleState.latestRequest;
  const policyMinDays = config.trial?.extensionMinDays || 1;
  const policyMaxDays = config.trial?.extensionMaxDays || 60;

  const isPaidTier = Boolean(sub.planTier && ['BASIC', 'PRO', 'ENTERPRISE'].includes(sub.planTier));
  const planTier = (isPaidTier ? sub.planTier! : 'BASIC') as 'BASIC' | 'PRO' | 'ENTERPRISE';
  const plan = PLAN_CATALOG[planTier] || PLAN_CATALOG.BASIC;
  const billingCycle = (sub.billingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY') as 'MONTHLY' | 'ANNUAL';

  const rawBase = billingCycle === 'ANNUAL'
    ? (plan.priceAnnualINR || Math.round(plan.priceMonthlyINR * 12 * 0.85))
    : (sub.agreedPrice || plan.priceMonthlyINR);
  const baseAmount = Number(rawBase) || 349;

  // SaaS subscriptions do not charge extra GST on top of plan price
  const taxAmount = 0;
  const payableAmount = Math.round(baseAmount * 100) / 100;

  const formattedLatestRequest = cycleState.latestRequest;
  const formattedPendingRequest = cycleState.pendingRequest;

  // Case E: Explicitly Canceled (or Paid subscription suspended)
  if (sub.status === 'CANCELED' || (sub.status === 'SUSPENDED' && Boolean(paidInvoice))) {
    return {
      isLocked: true,
      lockReason: 'SUSPENDED',
      subscriptionStatus: sub.status,
      tenantId,
      tenantName,
      policyMinDays,
      policyMaxDays,
      planTier,
      billingCycle,
      payableAmount,
      baseAmount,
      taxAmount,
      currency: 'INR',
      periodEnd: sub.currentPeriodEnd,
      message: 'Your fleet subscription is currently suspended or canceled. Please renew your plan to restore access.',
      trialDetails: {
        trialStatus: sub.status,
        tenantName,
        currentPlan: isPaidTier ? plan.name : 'Free Trial',
        canRequestTrialExtension: false,
        extensionUiStatus: cycleState.extensionUiStatus,
        policyBlockedReason: 'Account is suspended or canceled.',
        approvedCyclesCount: cycleState.approvedCyclesCount,
        maxExtensionCycles: cycleState.maxExtensionCycles,
        policyMinDays,
        policyMaxDays,
        originalTrialDays: 7,
        extendedTrialDays: Math.max(0, (sub.trialDurationDays || 7) - 7),
        totalTrialDays: sub.trialDurationDays || 7,
        trialStartDate: sub.trialStartDate,
        currentTrialExpiry: sub.trialEndsAt || sub.currentPeriodEnd,
        remainingDays: 0,
        remainingMs: 0,
        trialExtensionHistory: sub.trialExtensionHistory || [],
        latestExtensionRequest: formattedLatestRequest,
        pendingExtensionRequest: formattedPendingRequest,
        rejectedExtensionRequest: cycleState.rejectedRequest,
        approvedExtensionRequest: cycleState.approvedRequest,
      },
    };
  }

  const isTrialOrigin =
    sub.status === 'TRIALING' ||
    (!paidInvoice && sub.status !== 'ACTIVE' && (Boolean(sub.trialStartDate) || Boolean(sub.trialEndsAt) || !sub.planTier));

  // Case B & C: Free Trial Lifecycle (TRIALING or expired unpaid trial transitioned to PAST_DUE/SUSPENDED)
  if (isTrialOrigin) {
    const isAwaitingActivation = sub.status === 'TRIALING' && (sub.trialStartDate === null || sub.trialEndsAt === null);

    if (isAwaitingActivation) {
      return {
        isLocked: false,
        lockReason: 'NONE',
        subscriptionStatus: 'PENDING_ACTIVATION',
        tenantId,
        tenantName,
        policyMinDays,
        policyMaxDays,
        planTier: 'FREE_TRIAL',
        billingCycle,
        payableAmount: 0,
        baseAmount: 0,
        taxAmount: 0,
        currency: 'INR',
        periodEnd: null,
        message: 'Account is awaiting initial activation. The 7-day free trial will start upon setting your password.',
        trialDetails: {
          trialStatus: 'PENDING_ACTIVATION',
          tenantName,
          currentPlan: 'Free Trial',
          canRequestTrialExtension: false,
          policyMinDays,
          policyMaxDays,
          originalTrialDays: 7,
          extendedTrialDays: 0,
          totalTrialDays: 7,
          trialStartDate: null,
          originalTrialExpiry: null,
          currentTrialExpiry: null,
          remainingDays: 7,
          remainingMs: 7 * 24 * 60 * 60 * 1000,
          trialExtensionHistory: sub.trialExtensionHistory || [],
          latestExtensionRequest: null,
          pendingExtensionRequest: null,
        },
      };
    }

    const trialEnd = sub.trialEndsAt
      ? new Date(sub.trialEndsAt)
      : (sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null);

    const isTrialValid = sub.status === 'TRIALING' && Boolean(trialEnd && trialEnd.getTime() >= now.getTime());

    const originalTrialDays = 7;
    const totalTrialDays = sub.trialDurationDays || 7;
    const extendedTrialDays = Math.max(0, totalTrialDays - originalTrialDays);
    const trialStart = sub.trialStartDate ? new Date(sub.trialStartDate) : null;
    const originalTrialExpiry = trialStart ? new Date(trialStart.getTime() + 7 * 24 * 60 * 60 * 1000) : null;
    const remainingMs = trialEnd ? Math.max(0, trialEnd.getTime() - now.getTime()) : 0;
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));

    const trialDetails = {
      trialStatus: isTrialValid ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED',
      tenantName,
      currentPlan: 'Free Trial',
      canRequestTrialExtension: !isTrialValid && cycleState.canRequestTrialExtension,
      extensionUiStatus: cycleState.extensionUiStatus,
      policyBlockedReason: cycleState.policyBlockedReason,
      approvedCyclesCount: cycleState.approvedCyclesCount,
      maxExtensionCycles: cycleState.maxExtensionCycles,
      policyMinDays,
      policyMaxDays,
      originalTrialDays,
      extendedTrialDays,
      totalTrialDays,
      trialStartDate: trialStart,
      originalTrialExpiry,
      currentTrialExpiry: trialEnd,
      remainingDays,
      remainingMs,
      trialExtensionHistory: sub.trialExtensionHistory || [],
      latestExtensionRequest: formattedLatestRequest,
      pendingExtensionRequest: formattedPendingRequest,
      rejectedExtensionRequest: cycleState.rejectedRequest,
      approvedExtensionRequest: cycleState.approvedRequest,
    };

    if (isTrialValid) {
      return {
        isLocked: false,
        lockReason: 'NONE',
        subscriptionStatus: 'TRIAL_ACTIVE',
        tenantId,
        tenantName,
        policyMinDays,
        policyMaxDays,
        planTier: (sub.planTier || 'FREE_TRIAL') as any,
        billingCycle,
        payableAmount: 0,
        baseAmount: 0,
        taxAmount: 0,
        currency: 'INR',
        periodEnd: trialEnd,
        message: 'Your free trial is active. You have full operational access across CABZ.',
        trialDetails,
      };
    }

    if (paidInvoice && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd).getTime() >= now.getTime()) {
      return {
        isLocked: false,
        lockReason: 'NONE',
        subscriptionStatus: 'ACTIVE_PAID',
        tenantId,
        tenantName,
        policyMinDays,
        policyMaxDays,
        planTier: (sub.planTier || 'BASIC') as any,
        billingCycle,
        payableAmount,
        baseAmount,
        taxAmount,
        currency: 'INR',
        periodEnd: sub.currentPeriodEnd,
        message: 'Subscription is active and in good standing.',
      };
    }

    // Free trial expired (whether status remained TRIALING or lifecycle moved it to PAST_DUE/SUSPENDED)
    return {
      isLocked: true,
      lockReason: 'TRIAL_EXPIRED',
      subscriptionStatus: 'TRIAL_EXPIRED',
      tenantId,
      tenantName,
      policyMinDays,
      policyMaxDays,
      planTier: (sub.planTier || 'FREE_TRIAL') as any,
      billingCycle,
      payableAmount: 0,
      baseAmount: 0,
      taxAmount: 0,
      currency: 'INR',
      periodEnd: trialEnd,
      message: 'Your free trial has ended. To continue managing your fleet, vehicles, drivers and bookings, choose a subscription plan below or request a free trial extension.',
      availablePlans: [
        { planTier: 'BASIC', name: 'Starter Mobility', priceMonthlyINR: 299, priceAnnualINR: 3050, gstPercent: 0 },
        { planTier: 'PRO', name: 'Growth Fleet Pro', priceMonthlyINR: 349, priceAnnualINR: 3560, gstPercent: 0 },
        { planTier: 'ENTERPRISE', name: 'Enterprise Mobility Suite', priceMonthlyINR: 549, priceAnnualINR: 5600, gstPercent: 0 },
      ],
      trialDetails,
    };
  }

  // Case D: Paid Subscription Expired (date has passed or status is PAST_DUE)
  const isPastDueStatus = sub.status === 'PAST_DUE';
  const isPeriodEnded = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() < now.getTime() : false;

  if (isPastDueStatus || isPeriodEnded) {
    return {
      isLocked: true,
      lockReason: 'EXPIRED',
      subscriptionStatus: 'EXPIRED',
      tenantId,
      tenantName,
      policyMinDays,
      policyMaxDays,
      planTier,
      billingCycle,
      payableAmount,
      baseAmount,
      taxAmount,
      currency: 'INR',
      periodEnd: sub.currentPeriodEnd,
      message: 'Your subscription has expired. Please renew your plan to continue using CABZ.',
      trialDetails: {
        trialStatus: 'EXPIRED',
        tenantName,
        currentPlan: plan.name,
        canRequestTrialExtension: !paidInvoice && cycleState.canRequestTrialExtension,
        extensionUiStatus: cycleState.extensionUiStatus,
        policyBlockedReason: cycleState.policyBlockedReason,
        approvedCyclesCount: cycleState.approvedCyclesCount,
        maxExtensionCycles: cycleState.maxExtensionCycles,
        policyMinDays,
        policyMaxDays,
        originalTrialDays: 7,
        extendedTrialDays: Math.max(0, (sub.trialDurationDays || 7) - 7),
        totalTrialDays: sub.trialDurationDays || 7,
        trialStartDate: sub.trialStartDate,
        currentTrialExpiry: sub.trialEndsAt || sub.currentPeriodEnd,
        remainingDays: 0,
        remainingMs: 0,
        trialExtensionHistory: sub.trialExtensionHistory || [],
        latestExtensionRequest: formattedLatestRequest,
        pendingExtensionRequest: formattedPendingRequest,
        rejectedExtensionRequest: cycleState.rejectedRequest,
        approvedExtensionRequest: cycleState.approvedRequest,
      },
    };
  }

  // Case A: Active & Paid & Within Validity Period
  return {
    isLocked: false,
    lockReason: 'NONE',
    subscriptionStatus: 'ACTIVE_PAID',
    tenantId,
    tenantName,
    policyMinDays,
    policyMaxDays,
    planTier,
    billingCycle,
    payableAmount,
    baseAmount,
    taxAmount,
    currency: 'INR',
    periodEnd: sub.currentPeriodEnd,
    message: 'Subscription is active and in good standing.',
  };
}

/**
 * Express Middleware: requireSubscriptionAccess
 * Blocks all protected fleet operational requests if tenant subscription requires payment, is expired, or is suspended.
 */
export const requireSubscriptionAccess = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const ctx = getTenantContext();
    const isSuperAdmin = ctx?.isPlatformSuperAdmin ||
      (req as any).user?.role === 'superadmin' ||
      (req as any).role === 'superadmin';

    if (isSuperAdmin) {
      return next();
    }

    const tenantId = ctx?.tenantId ||
      (req as any).tenantId ||
      (req as any).user?.tenantId ||
      (req.headers && (req.headers['x-tenant-id'] as string)) ||
      ROOT_TENANT_ID;
    if (tenantId === ROOT_TENANT_ID) {
      return next();
    }

    // Always permit profile info, current user context, and session termination
    const exemptPaths = ['/profile', '/getCurrentUser', '/logout', '/public', '/contact-info'];
    if (exemptPaths.some((p) => req.path.startsWith(p))) {
      return next();
    }

    const evaluation = await evaluateTenantSubscriptionLock(tenantId, false);

    if (evaluation.isLocked) {
      return res.status(403).json({
        success: false,
        code: 'SUBSCRIPTION_PAYMENT_REQUIRED',
        subscriptionRequired: true,
        requiresPayment: true,
        isLocked: true,
        tenantId: evaluation.tenantId,
        tenantName: evaluation.tenantName,
        policyMinDays: evaluation.policyMinDays,
        policyMaxDays: evaluation.policyMaxDays,
        lockReason: evaluation.lockReason,
        subscriptionStatus: evaluation.subscriptionStatus,
        planTier: evaluation.planTier,
        billingCycle: evaluation.billingCycle,
        payableAmount: evaluation.payableAmount,
        baseAmount: evaluation.baseAmount,
        taxAmount: evaluation.taxAmount,
        currency: evaluation.currency,
        periodEnd: evaluation.periodEnd,
        message: evaluation.message,
        trialDetails: evaluation.trialDetails,
      });
    }

    return next();
  } catch (error) {
    console.error('Error in requireSubscriptionAccess middleware:', error);
    return next(error);
  }
};

/**
 * Controller endpoint: GET /api/tenants/current/subscription-lock-status
 */
export const getSubscriptionLockStatus = async (req: Request, res: Response) => {
  try {
    const ctx = getTenantContext();
    const isSuperAdmin = ctx?.isPlatformSuperAdmin ||
      (req as any).user?.role === 'superadmin' ||
      (req as any).role === 'superadmin';

    const tenantId = ctx?.tenantId ||
      (req as any).tenantId ||
      (req as any).user?.tenantId ||
      (req.headers && (req.headers['x-tenant-id'] as string)) ||
      ROOT_TENANT_ID;

    const evaluation = await evaluateTenantSubscriptionLock(tenantId, isSuperAdmin);

    return res.status(200).json({
      success: true,
      ...evaluation,
    });
  } catch (error) {
    console.error('Error fetching subscription lock status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve subscription lock status.',
    });
  }
};
