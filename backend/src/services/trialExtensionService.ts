import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { Op } from 'sequelize';
import sequelize from '../config/dbConfig';
import config from '../config/config';
import { Tenant } from '../models/tenant';
import { TenantSubscription } from '../models/tenantSubscription';
import { SubscriptionInvoice } from '../models/subscriptionInvoice';
import { TrialExtensionRequest } from '../models/trialExtensionRequest';
import { getTenantContext, ROOT_TENANT_ID } from '../context/tenantContext';
import { sendNotification, getSuperAdminEmail } from './notificationService';

const getTrialExtensionPolicy = () => ({
  minDays: config.trial?.extensionMinDays || 1,
  maxDays: config.trial?.extensionMaxDays || 60,
  defaultDays: config.trial?.defaultRequestDays || 7,
  maxExtensionCycles: config.trial?.maxExtensionCycles || 2,
});

export type TrialExtensionUiStatus =
  | 'NONE'
  | 'PENDING'
  | 'REJECTED'
  | 'APPROVED'
  | 'EXTENDED_EXPIRED';

export interface TrialExtensionCycleEvaluation {
  extensionUiStatus: TrialExtensionUiStatus;
  canRequestTrialExtension: boolean;
  policyBlockedReason: string | null;
  approvedCyclesCount: number;
  maxExtensionCycles: number;
  pendingRequest: any | null;
  rejectedRequest: any | null;
  approvedRequest: any | null;
  latestRequest: any | null;
}

const formatRequestSummary = (r: any) =>
  r
    ? {
        requestId: r.requestId,
        requestedDays: r.requestedDays,
        approvedDays: r.approvedDays,
        status: r.status,
        reason: r.reason,
        adminNotes: r.adminNotes,
        requestedAt: r.requestedAt,
        reviewedAt: r.reviewedAt,
        previousExpiry: r.previousExpiry,
        newExpiry: r.newExpiry,
        extensionType: r.extensionType,
      }
    : null;

/**
 * Authoritative evaluator for the 5 Free Trial Extension states within the current trial cycle:
 * A: NONE (eligible to request)
 * B: PENDING (blocked; under SuperAdmin review)
 * C: REJECTED in current cycle (blocked; cannot resubmit for same trial cycle)
 * D: APPROVED & Active (unlocked; displays approval + new expiry)
 * E: EXTENDED_EXPIRED (previous approved extension ended; allows new cycle only within policy limit)
 */
export function evaluateTrialExtensionCycleState(
  requests: any[],
  sub: { status?: string; trialEndsAt?: Date | string | null; currentPeriodEnd?: Date | string | null },
  now: Date = new Date()
): TrialExtensionCycleEvaluation {
  const policy = getTrialExtensionPolicy();
  const sorted = [...(requests || [])].sort(
    (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
  );

  const latestRaw = sorted[0] || null;
  const pendingRaw = sorted.find((r) => r.status === 'PENDING') || null;
  const approvedList = sorted.filter((r) => r.status === 'APPROVED');
  const latestApprovedRaw = approvedList[0] || null;
  const latestRejectedRaw = sorted.find((r) => r.status === 'REJECTED') || null;

  const currentExpiryDate = sub?.trialEndsAt
    ? new Date(sub.trialEndsAt)
    : sub?.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd)
    : null;

  const isTrialActiveNow =
    sub?.status === 'TRIALING' &&
    Boolean(currentExpiryDate && currentExpiryDate.getTime() >= now.getTime());

  // Determine whether the most recent rejection belongs to the current trial cycle
  const rejectionTs = latestRejectedRaw
    ? new Date(latestRejectedRaw.reviewedAt || latestRejectedRaw.requestedAt).getTime()
    : 0;
  const latestApprovalTs = latestApprovedRaw
    ? new Date(latestApprovedRaw.reviewedAt || latestApprovedRaw.requestedAt).getTime()
    : 0;

  const isRejectedInCurrentCycle = Boolean(
    latestRejectedRaw &&
      latestApprovalTs <= rejectionTs &&
      (!latestRejectedRaw.previousExpiry ||
        !currentExpiryDate ||
        currentExpiryDate.getTime() <= new Date(latestRejectedRaw.previousExpiry).getTime() + 60_000)
  );

  if (pendingRaw) {
    return {
      extensionUiStatus: 'PENDING',
      canRequestTrialExtension: false,
      policyBlockedReason: 'You already have a pending trial extension request under review by the Super Admin.',
      approvedCyclesCount: approvedList.length,
      maxExtensionCycles: policy.maxExtensionCycles,
      pendingRequest: formatRequestSummary(pendingRaw),
      rejectedRequest: isRejectedInCurrentCycle ? formatRequestSummary(latestRejectedRaw) : null,
      approvedRequest: formatRequestSummary(latestApprovedRaw),
      latestRequest: formatRequestSummary(latestRaw),
    };
  }

  if (isRejectedInCurrentCycle && latestRejectedRaw) {
    return {
      extensionUiStatus: 'REJECTED',
      canRequestTrialExtension: false,
      policyBlockedReason:
        'Your free trial extension request for this trial cycle was rejected by the Super Admin. Duplicate resubmission is not permitted for the same trial cycle.',
      approvedCyclesCount: approvedList.length,
      maxExtensionCycles: policy.maxExtensionCycles,
      pendingRequest: null,
      rejectedRequest: formatRequestSummary(latestRejectedRaw),
      approvedRequest: formatRequestSummary(latestApprovedRaw),
      latestRequest: formatRequestSummary(latestRaw),
    };
  }

  if (isTrialActiveNow && latestApprovedRaw) {
    return {
      extensionUiStatus: 'APPROVED',
      canRequestTrialExtension: false,
      policyBlockedReason: 'Your free trial extension is already active.',
      approvedCyclesCount: approvedList.length,
      maxExtensionCycles: policy.maxExtensionCycles,
      pendingRequest: null,
      rejectedRequest: null,
      approvedRequest: formatRequestSummary(latestApprovedRaw),
      latestRequest: formatRequestSummary(latestRaw),
    };
  }

  if (!isTrialActiveNow && approvedList.length > 0) {
    const withinPolicyLimit = approvedList.length < policy.maxExtensionCycles;
    return {
      extensionUiStatus: 'EXTENDED_EXPIRED',
      canRequestTrialExtension: withinPolicyLimit,
      policyBlockedReason: withinPolicyLimit
        ? null
        : `Maximum free trial extension cycles (${policy.maxExtensionCycles}) reached for this account. Please activate a paid subscription plan to continue.`,
      approvedCyclesCount: approvedList.length,
      maxExtensionCycles: policy.maxExtensionCycles,
      pendingRequest: null,
      rejectedRequest: null,
      approvedRequest: formatRequestSummary(latestApprovedRaw),
      latestRequest: formatRequestSummary(latestRaw),
    };
  }

  return {
    extensionUiStatus: 'NONE',
    canRequestTrialExtension: true,
    policyBlockedReason: null,
    approvedCyclesCount: approvedList.length,
    maxExtensionCycles: policy.maxExtensionCycles,
    pendingRequest: null,
    rejectedRequest: null,
    approvedRequest: formatRequestSummary(latestApprovedRaw),
    latestRequest: formatRequestSummary(latestRaw),
  };
}

const resolveReviewerLabel = (req: Request): string => {
  const userObj = (req as any).user;
  return (
    userObj?.username ||
    userObj?.userId ||
    (req as any).email ||
    (req as any).userId ||
    'SuperAdmin'
  );
};

/**
 * Fleet Admin: Submit a request for additional Free Trial days.
 * POST /api/subscriptions/trial-extension/request
 */
export const requestTrialExtension = async (req: Request, res: Response) => {
  try {
    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId;
    const callerRole = String((req as any).role || (req as any).roles || (req as any).user?.role || '').toLowerCase();

    if (['user', 'manager', 'driver', 'demo', 'customer'].includes(callerRole)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only fleet operators/administrators can request a free trial extension.',
      });
    }

    if (!tenantId || tenantId === ROOT_TENANT_ID) {
      return res.status(400).json({
        success: false,
        message: 'Invalid tenant context. Root administrator cannot request trial extensions.',
      });
    }

    const policy = getTrialExtensionPolicy();
    const rawRequestedDays = req.body.requestedDays;
    const isDaysOmitted =
      rawRequestedDays === undefined ||
      rawRequestedDays === null ||
      String(rawRequestedDays).trim() === '';
    const days = isDaysOmitted ? policy.defaultDays : parseInt(String(rawRequestedDays), 10);

    if (
      isNaN(days) ||
      !Number.isInteger(days) ||
      days < policy.minDays ||
      days > policy.maxDays
    ) {
      return res.status(400).json({
        success: false,
        message: `Please provide a valid number of requested trial days (between ${policy.minDays} and ${policy.maxDays} days).`,
      });
    }

    const cleanReason = (req.body.reason || '').trim();
    if (!cleanReason || cleanReason.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a clear reason / business justification for the extension request (minimum 5 characters).',
      });
    }

    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant account not found.',
      });
    }

    const sub = await TenantSubscription.findOne({ where: { tenantId } });
    if (!sub) {
      return res.status(404).json({
        success: false,
        message: 'Subscription record not found for tenant.',
      });
    }

    if (sub.status === 'TRIALING' && !sub.trialStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Your account is pending activation. The 7-day free trial begins once you activate your account by setting your password.',
      });
    }

    // Evaluate authoritative per-cycle eligibility (Pending, Same-Cycle Rejected, Active Approved, Policy Limits)
    const now = new Date();
    const tenantRequests = await TrialExtensionRequest.findAll({
      where: { tenantId },
      order: [['requestedAt', 'DESC']],
      limit: 20,
    });

    const cycleState = evaluateTrialExtensionCycleState(tenantRequests, sub, now);

    if (cycleState.extensionUiStatus === 'PENDING' && cycleState.pendingRequest) {
      return res.status(400).json({
        success: false,
        code: 'TRIAL_EXTENSION_ALREADY_PENDING',
        message: 'You already have a pending trial extension request under review by the platform administrator.',
        data: {
          requestId: cycleState.pendingRequest.requestId,
          requestedDays: cycleState.pendingRequest.requestedDays,
          requestedAt: cycleState.pendingRequest.requestedAt,
          status: 'PENDING',
        },
      });
    }

    if (cycleState.extensionUiStatus === 'REJECTED') {
      return res.status(403).json({
        success: false,
        code: 'TRIAL_EXTENSION_REJECTED_SAME_CYCLE',
        message:
          cycleState.policyBlockedReason ||
          'Your free trial extension request for this trial cycle was rejected by the Super Admin. Resubmission is not allowed in the same trial cycle.',
        data: {
          status: 'REJECTED',
          rejectedRequest: cycleState.rejectedRequest,
        },
      });
    }

    if (!cycleState.canRequestTrialExtension) {
      return res.status(403).json({
        success: false,
        code: 'TRIAL_EXTENSION_POLICY_BLOCKED',
        message:
          cycleState.policyBlockedReason ||
          'Free trial extension is not available for your account right now.',
        data: {
          extensionUiStatus: cycleState.extensionUiStatus,
          approvedCyclesCount: cycleState.approvedCyclesCount,
          maxExtensionCycles: cycleState.maxExtensionCycles,
        },
      });
    }

    const existingExpiry = sub.trialEndsAt
      ? new Date(sub.trialEndsAt)
      : (sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : now);

    const newRequest = await TrialExtensionRequest.create({
      requestId: uuidv4(),
      tenantId,
      requestedDays: days,
      approvedDays: null,
      reason: cleanReason,
      status: 'PENDING',
      requestedAt: now,
      previousExpiry: existingExpiry,
      newExpiry: null,
      extensionType: null,
      adminNotes: null,
    });

    // Dispatch notification to SuperAdmin
    try {
      const superAdminEmail = await getSuperAdminEmail();
      const formattedExpiry = existingExpiry.toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
      });

      await sendNotification({
        channel: 'EMAIL',
        recipient: superAdminEmail,
        templateCode: 'TRIAL_EXTENSION_REQUESTED_SUPERADMIN',
        subject: `CABZ – New Free Trial Extension Request: ${tenant.name}`,
        body: `Dear Platform Administrator,\n\n` +
          `A new Free Trial Extension Request has been submitted for your review.\n\n` +
          `FLEET OPERATOR DETAILS:\n` +
          `• Fleet Name: ${tenant.name}\n` +
          `• Contact Email: ${tenant.contactEmail || 'N/A'}\n` +
          `• Contact Phone: ${tenant.contactPhone || 'N/A'}\n` +
          `• Current Trial Expiry: ${formattedExpiry}\n` +
          `• Requested Extension: ${days} Additional Days\n` +
          `• Reason / Justification:\n"${cleanReason}"\n\n` +
          `Please review and approve or reject this request in the SuperAdmin Free Trial Management portal:\n` +
          `/admin/trial-management\n\n` +
          `Best regards,\nCABZ SaaS Automation`,
        referenceEntity: 'TENANT',
        referenceId: tenantId,
        idempotencyKey: `TRIAL_EXT_REQ_${newRequest.requestId}`,
        metadata: {
          tenantId,
          requestId: newRequest.requestId,
          idempotencyKey: `TRIAL_EXT_REQ_${newRequest.requestId}`,
          fleetName: tenant.name,
          requestedDays: String(days),
          reason: cleanReason,
          actionText: 'Review Extension Request',
        },
      });
    } catch (notifErr) {
      console.warn('[TrialExtensionService] Notice: SuperAdmin notification dispatch warning:', notifErr);
    }

    return res.status(201).json({
      success: true,
      message: `Your request for ${days} additional free trial days has been submitted successfully and is pending SuperAdmin review.`,
      data: {
        ...(newRequest.toJSON ? newRequest.toJSON() : newRequest),
        tenantName: tenant.displayName || tenant.name,
        currentPlan: sub.planTier || 'FREE_TRIAL',
        currentExpiry: existingExpiry,
        subscriptionStatus: sub.status,
      },
    });
  } catch (error: any) {
    console.error('Error submitting trial extension request:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * Fleet Admin: Get trial extension request history for current tenant.
 * GET /api/subscriptions/trial-extension/history
 */
export const getTenantTrialExtensionHistory = async (req: Request, res: Response) => {
  try {
    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId;

    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Missing tenant context.' });
    }

    const [requests, sub] = await Promise.all([
      TrialExtensionRequest.findAll({
        where: { tenantId },
        order: [['requestedAt', 'DESC']],
      }),
      TenantSubscription.findOne({ where: { tenantId } }),
    ]);

    const cycleState = evaluateTrialExtensionCycleState(
      requests,
      sub || { status: 'PAST_DUE', trialEndsAt: null, currentPeriodEnd: null }
    );

    return res.status(200).json({
      success: true,
      data: {
        requests,
        pendingRequest: cycleState.pendingRequest,
        totalRequests: requests.length,
        cycleState,
      },
    });
  } catch (error: any) {
    console.error('Error fetching tenant trial extension history:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * SuperAdmin: Get all trial extension requests with filters.
 * GET /api/admin/trial-extensions
 */
export const getSuperAdminTrialExtensionRequests = async (req: Request, res: Response) => {
  try {
    const statusFilter = (req.query.status as string) || 'ALL';
    const search = ((req.query.search as string) || '').trim().toLowerCase();

    const whereClause: any = {};
    if (statusFilter && statusFilter !== 'ALL') {
      whereClause.status = statusFilter.toUpperCase();
    }

    const policy = getTrialExtensionPolicy();
    const requests = await TrialExtensionRequest.findAll({
      where: whereClause,
      include: [
        {
          model: Tenant,
          attributes: ['tenantId', 'name', 'displayName', 'code', 'slug', 'contactEmail', 'contactPhone', 'legalName', 'status', 'planTier'],
        },
      ],
      order: [['requestedAt', 'DESC']],
    });

    const tenantIds = Array.from(new Set(requests.map((r) => r.tenantId).filter(Boolean)));
    const subs = tenantIds.length > 0
      ? await TenantSubscription.findAll({
          where: { tenantId: { [Op.in]: tenantIds } },
          attributes: ['tenantId', 'planTier', 'status', 'trialEndsAt', 'currentPeriodEnd', 'trialDurationDays'],
        })
      : [];
    const subMap = new Map(subs.map((s) => [s.tenantId, s]));

    const statusWeight: Record<string, number> = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
    const enriched = requests
      .map((r: any) => {
        const plain = r.toJSON ? r.toJSON() : { ...r };
        const sub = subMap.get(plain.tenantId);
        const currentTrialExpiry = sub?.trialEndsAt || sub?.currentPeriodEnd || plain.previousExpiry || null;
        return {
          ...plain,
          tenantName: plain.tenant?.displayName || plain.tenant?.name || 'Fleet Operator',
          currentPlan: sub?.planTier || plain.tenant?.planTier || 'FREE_TRIAL',
          currentTrialExpiry,
          subscriptionStatus: sub?.status || plain.tenant?.status || 'TRIALING',
          policyMinDays: policy.minDays,
          policyMaxDays: policy.maxDays,
        };
      })
      .sort((a: any, b: any) => {
        const sw = (statusWeight[a.status] ?? 9) - (statusWeight[b.status] ?? 9);
        if (sw !== 0) return sw;
        return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
      });

    let filtered = enriched;
    if (search) {
      filtered = enriched.filter((r: any) => {
        const fleetName = (r.tenantName || r.tenant?.name || '').toLowerCase();
        const tId = (r.tenantId || '').toLowerCase();
        const contactEmail = (r.tenant?.contactEmail || '').toLowerCase();
        const code = (r.tenant?.code || '').toLowerCase();
        const reason = (r.reason || '').toLowerCase();
        return (
          fleetName.includes(search) ||
          tId.includes(search) ||
          contactEmail.includes(search) ||
          code.includes(search) ||
          reason.includes(search)
        );
      });
    }

    const pendingCount = enriched.filter((r) => r.status === 'PENDING').length;
    const approvedCount = enriched.filter((r) => r.status === 'APPROVED').length;
    const rejectedCount = enriched.filter((r) => r.status === 'REJECTED').length;

    return res.status(200).json({
      success: true,
      policyMinDays: policy.minDays,
      policyMaxDays: policy.maxDays,
      data: {
        requests: filtered,
        policyMinDays: policy.minDays,
        policyMaxDays: policy.maxDays,
        counts: {
          total: enriched.length,
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
        },
      },
    });
  } catch (error: any) {
    console.error('Error fetching trial extension requests for admin:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * SuperAdmin: Free Trial Management Overview across all fleets.
 * GET /api/admin/trial-management
 */
export const getSuperAdminTrialManagementOverview = async (req: Request, res: Response) => {
  try {
    const tenants = await Tenant.findAll({
      where: {
        tenantId: { [Op.ne]: ROOT_TENANT_ID },
      },
      include: [
        {
          model: TenantSubscription,
        },
      ],
      order: [['createdAt', 'DESC']],
    });

    const now = new Date();

    // Query all extension requests and paid invoices once (authoritative, no N+1)
    const [allRequests, paidInvoices] = await Promise.all([
      TrialExtensionRequest.findAll({
        order: [['requestedAt', 'DESC']],
      }),
      SubscriptionInvoice.findAll({
        where: { paymentStatus: 'PAID' },
        attributes: ['tenantId'],
      }),
    ]);

    const paidTenantIds = new Set(paidInvoices.map((inv: any) => inv.tenantId));

    const overview = tenants.map((t: any) => {
      const sub = t.subscription;
      const hasPaidInvoice = paidTenantIds.has(t.tenantId);
      const isAwaitingActivation = sub?.status === 'TRIALING' && !sub?.trialStartDate;
      const trialEnd = sub?.trialEndsAt
        ? new Date(sub.trialEndsAt)
        : (sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null);
      const isTrialing = sub?.status === 'TRIALING';
      const isTrialValid = isTrialing && Boolean(trialEnd && trialEnd.getTime() >= now.getTime());
      const isPaidActive = sub?.status === 'ACTIVE' && (hasPaidInvoice || ['BASIC', 'PRO', 'ENTERPRISE'].includes(String(sub?.planTier || '').toUpperCase()));
      const isTrialOrigin =
        isTrialing ||
        (!hasPaidInvoice &&
          sub?.status !== 'ACTIVE' &&
          sub?.status !== 'CANCELED' &&
          (Boolean(sub?.trialStartDate) || Boolean(sub?.trialEndsAt) || !sub?.planTier));

      const originalDays = 7;
      const totalDays = Number(sub?.trialDurationDays) || 7;
      const extendedDays = Math.max(0, totalDays - originalDays);

      const remainingMs = trialEnd ? Math.max(0, trialEnd.getTime() - now.getTime()) : 0;
      const remainingDays = isAwaitingActivation ? 7 : Math.ceil(remainingMs / (24 * 60 * 60 * 1000));

      const tenantRequests = allRequests.filter((r) => r.tenantId === t.tenantId);
      const pendingRequest = tenantRequests.find((r) => r.status === 'PENDING') || null;

      let displayStatus = 'UNKNOWN';
      if (isPaidActive || sub?.status === 'ACTIVE') {
        displayStatus = 'PAID_ACTIVE';
      } else if (isAwaitingActivation) {
        displayStatus = 'PENDING_ACTIVATION';
      } else if (isTrialing && isTrialValid) {
        displayStatus = 'TRIAL_ACTIVE';
      } else if (isTrialOrigin && (!trialEnd || trialEnd.getTime() < now.getTime() || sub?.status === 'PAST_DUE' || sub?.status === 'SUSPENDED')) {
        displayStatus = 'TRIAL_EXPIRED';
      } else if (sub?.status === 'PAST_DUE') {
        displayStatus = 'PAST_DUE';
      } else {
        displayStatus = sub?.status || 'TRIAL_EXPIRED';
      }

      return {
        tenantId: t.tenantId,
        fleetName: t.name,
        displayName: t.displayName || t.name,
        code: t.code,
        slug: t.slug,
        contactEmail: t.contactEmail,
        contactPhone: t.contactPhone,
        registeredAt: t.createdAt,
        planTier: isAwaitingActivation ? 'FREE_TRIAL' : (sub?.planTier || 'FREE_TRIAL'),
        status: isAwaitingActivation ? 'PENDING_ACTIVATION' : (sub?.status || 'TRIALING'),
        displayStatus,
        trialStatusText: isAwaitingActivation ? 'Awaiting Account Activation' : (displayStatus === 'TRIAL_ACTIVE' ? 'Active' : (displayStatus === 'TRIAL_EXPIRED' ? 'Expired' : displayStatus)),
        trialStartDate: sub?.trialStartDate || null,
        trialEndsAt: trialEnd,
        trialDurationDays: totalDays,
        originalTrialDays: originalDays,
        extendedTrialDays: extendedDays,
        remainingDays: isAwaitingActivation ? 7 : (isTrialValid ? remainingDays : 0),
        isTrialValid: isAwaitingActivation ? false : isTrialValid,
        isAwaitingActivation,
        hasPendingRequest: !!pendingRequest,
        pendingRequest: pendingRequest ? {
          requestId: pendingRequest.requestId,
          requestedDays: pendingRequest.requestedDays,
          reason: pendingRequest.reason,
          requestedAt: pendingRequest.requestedAt,
        } : null,
        extensionCount: tenantRequests.filter((r) => r.status === 'APPROVED').length,
        totalRequestsCount: tenantRequests.length,
      };
    });

    const activeTrialsCount = overview.filter((o) => o.displayStatus === 'TRIAL_ACTIVE').length;
    const expiredTrialsCount = overview.filter((o) => o.displayStatus === 'TRIAL_EXPIRED').length;
    const pendingRequestsCount = overview.filter((o) => o.hasPendingRequest).length;
    const paidSubscriptionsCount = overview.filter((o) => o.displayStatus === 'PAID_ACTIVE').length;

    return res.status(200).json({
      success: true,
      data: {
        fleets: overview,
        metrics: {
          totalFleets: overview.length,
          activeTrials: activeTrialsCount,
          expiredTrials: expiredTrialsCount,
          pendingRequests: pendingRequestsCount,
          paidSubscriptions: paidSubscriptionsCount,
        },
      },
    });
  } catch (error: any) {
    console.error('Error fetching trial management overview:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * SuperAdmin: Approve a trial extension request.
 * POST /api/admin/trial-extensions/:requestId/approve
 */
export const approveTrialExtensionRequest = async (req: Request, res: Response) => {
  const tx = await sequelize.transaction();
  try {
    const { requestId } = req.params;
    const { approvedDays: customApprovedDays, adminNotes } = req.body;
    const policy = getTrialExtensionPolicy();

    const request = await TrialExtensionRequest.findByPk(requestId, {
      include: [{ model: Tenant }],
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });

    if (!request) {
      await tx.rollback();
      return res.status(404).json({ success: false, message: 'Trial extension request not found.' });
    }

    if (request.status !== 'PENDING') {
      await tx.rollback();
      return res.status(400).json({
        success: false,
        message: `This request has already been ${request.status.toLowerCase()}. Cannot process again.`,
      });
    }

    const tenant = request.tenant || await Tenant.findByPk(request.tenantId, { transaction: tx });
    if (!tenant) {
      await tx.rollback();
      return res.status(404).json({ success: false, message: 'Tenant not found.' });
    }

    const sub = await TenantSubscription.findOne({
      where: { tenantId: request.tenantId },
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });
    if (!sub) {
      await tx.rollback();
      return res.status(404).json({ success: false, message: 'Subscription record not found.' });
    }

    if (sub.status === 'TRIALING' && !sub.trialStartDate) {
      await tx.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot approve trial extension for an account that is awaiting activation. The 7-day trial starts upon setting the password.',
      });
    }

    // Determine approved days (either customized or the originally requested days)
    const hasCustomDays = customApprovedDays !== undefined && customApprovedDays !== null && String(customApprovedDays).trim() !== '';
    const days = hasCustomDays ? parseInt(String(customApprovedDays), 10) : request.requestedDays;
    if (!days || isNaN(days) || !Number.isInteger(days) || days < policy.minDays || days > policy.maxDays) {
      await tx.rollback();
      return res.status(400).json({
        success: false,
        message: `Invalid approved days (must be between ${policy.minDays} and ${policy.maxDays} days per policy).`,
      });
    }

    const now = new Date();
    const previousExpiry = sub.trialEndsAt
      ? new Date(sub.trialEndsAt)
      : (sub.currentPeriodEnd
        ? new Date(sub.currentPeriodEnd)
        : (sub.trialStartDate
          ? new Date(new Date(sub.trialStartDate).getTime() + (sub.trialDurationDays || 7) * 24 * 60 * 60 * 1000)
          : now));

    // Authoritative Rule: New effective expiry = previous effective expiry + approved extension duration
    const newExpiry = new Date(previousExpiry.getTime() + days * 24 * 60 * 60 * 1000);
    const isExtendedExpiryValid = newExpiry.getTime() > now.getTime();
    const reviewer = resolveReviewerLabel(req);

    // 1. Update TrialExtensionRequest record atomically
    await request.update({
      approvedDays: days,
      status: 'APPROVED',
      reviewedBy: reviewer,
      reviewedAt: now,
      previousExpiry: previousExpiry,
      newExpiry,
      extensionType: 'REQUEST_APPROVED',
      adminNotes: adminNotes ? String(adminNotes).trim() : 'Extension request approved by SuperAdmin',
    }, { transaction: tx });

    // 2. Update TenantSubscription & Tenant status cleanly (reactivate only if resulting newExpiry is still valid)
    const currentHistory = Array.isArray(sub.trialExtensionHistory) ? sub.trialExtensionHistory : [];
    const newHistoryEntry = {
      requestId: request.requestId,
      extendedBy: reviewer,
      extendedAt: now,
      daysAdded: days,
      previousExpiry: previousExpiry,
      newExpiry,
      reason: request.reason,
      adminNotes: adminNotes || '',
      extensionType: 'REQUEST_APPROVED',
    };
    const newDuration = (Number(sub.trialDurationDays) || 7) + days;
    const nextSubStatus = isExtendedExpiryValid ? 'TRIALING' : sub.status;
    const nextTenantStatus = isExtendedExpiryValid ? 'TRIALING' : tenant.status;

    await sub.update({
      trialEndsAt: newExpiry,
      currentPeriodEnd: newExpiry,
      trialDurationDays: newDuration,
      trialExtensionHistory: [...currentHistory, newHistoryEntry],
      status: nextSubStatus,
    }, { transaction: tx });

    await tenant.update({
      status: nextTenantStatus,
    }, { transaction: tx });

    await tx.commit();

    // 3. Dispatch confirmation notification to Fleet Admin
    try {
      if (tenant.contactEmail && tenant.contactEmail.includes('@')) {
        const formattedNewExpiry = newExpiry.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
        });

        await sendNotification({
          channel: 'EMAIL',
          recipient: tenant.contactEmail,
          templateCode: 'TRIAL_EXTENSION_APPROVED',
          subject: `CABZ – Your Free Trial Has Been Extended | ${days} Additional Days Granted`,
          body: `Dear ${tenant.name} Administrator,\n\n` +
            `Great news! Your request for additional Free Trial days has been APPROVED by the platform administrator.\n\n` +
            `TRIAL EXTENSION DETAILS:\n` +
            `• Fleet Name: ${tenant.name}\n` +
            `• Additional Days Granted: ${days} Days\n` +
            `• New Free Trial Expiry: ${formattedNewExpiry}\n` +
            `• Trial Status: ${isExtendedExpiryValid ? 'FREE TRIAL ACTIVE' : 'EXPIRED (EXTEND FURTHER OR UPGRADE)'}\n\n` +
            (adminNotes ? `Admin Note: ${adminNotes}\n\n` : '') +
            `Your full operational access across CABZ (bookings, dispatch, vehicles, drivers & corporate accounts) is active and ready to use.\n\n` +
            `Log in to your fleet portal anytime:\n` +
            `/login\n\n` +
            `Best regards,\nCABZ SaaS Platform Team`,
          referenceEntity: 'TENANT',
          referenceId: tenant.tenantId,
          idempotencyKey: `TRIAL_EXT_APP_${request.requestId}`,
          metadata: {
            tenantId: tenant.tenantId,
            requestId: request.requestId,
            idempotencyKey: `TRIAL_EXT_APP_${request.requestId}`,
            fleetName: tenant.name,
            approvedDays: String(days),
            newExpiry: formattedNewExpiry,
            adminNotes: adminNotes || '',
            actionText: 'Open Fleet Portal',
          },
        });
      }
    } catch (notifErr) {
      console.warn('[TrialExtensionService] Approval email dispatch warning:', notifErr);
    }

    return res.status(200).json({
      success: true,
      message: isExtendedExpiryValid
        ? `Successfully approved request and extended free trial by ${days} days for ${tenant.name}. Access is restored immediately.`
        : `Approved +${days} days for ${tenant.name}, but calculated expiry (${newExpiry.toLocaleDateString('en-IN')}) remains in the past so trial remains locked.`,
      data: {
        request,
        previousExpiry,
        newExpiry,
        daysAdded: days,
        accessRestored: isExtendedExpiryValid,
        status: 'APPROVED',
      },
    });
  } catch (error: any) {
    try { await tx.rollback(); } catch {}
    console.error('Error approving trial extension request:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * SuperAdmin: Reject a trial extension request.
 * POST /api/admin/trial-extensions/:requestId/reject
 */
export const rejectTrialExtensionRequest = async (req: Request, res: Response) => {
  const tx = await sequelize.transaction();
  try {
    const { requestId } = req.params;
    const { reason, adminNotes } = req.body;

    const rejectionReason = (reason || adminNotes || '').trim();
    if (!rejectionReason || rejectionReason.length < 5) {
      await tx.rollback();
      return res.status(400).json({
        success: false,
        message: 'Please provide a clear reason for rejecting the extension request (minimum 5 characters).',
      });
    }

    const request = await TrialExtensionRequest.findByPk(requestId, {
      include: [{ model: Tenant }],
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });

    if (!request) {
      await tx.rollback();
      return res.status(404).json({ success: false, message: 'Trial extension request not found.' });
    }

    if (request.status !== 'PENDING') {
      await tx.rollback();
      return res.status(400).json({
        success: false,
        message: `This request has already been ${request.status.toLowerCase()}. Cannot process again.`,
      });
    }

    const reviewer = resolveReviewerLabel(req);
    const now = new Date();

    await request.update({
      status: 'REJECTED',
      reviewedBy: reviewer,
      reviewedAt: now,
      extensionType: 'REJECTED',
      adminNotes: rejectionReason,
    }, { transaction: tx });

    await tx.commit();

    const tenant = request.tenant || await Tenant.findByPk(request.tenantId);

    // Dispatch rejection notification to Fleet Admin
    try {
      if (tenant?.contactEmail && tenant.contactEmail.includes('@')) {
        await sendNotification({
          channel: 'EMAIL',
          recipient: tenant.contactEmail,
          templateCode: 'TRIAL_EXTENSION_REJECTED',
          subject: `CABZ – Free Trial Extension Request Update: ${tenant.name}`,
          body: `Dear ${tenant.name} Administrator,\n\n` +
            `Thank you for using the CABZ Smart Fleet Mobility platform.\n\n` +
            `Regarding your recent request for additional Free Trial days: after review, your request could not be approved at this time.\n\n` +
            `Reason:\n${rejectionReason}\n\n` +
            `To continue operating your fleet without interruption, you can select and activate a paid subscription plan anytime from your dashboard:\n` +
            `/admin/billing\n\n` +
            `If you have questions or need assistance, our support team is available at support@cabz.com.\n\n` +
            `Best regards,\nCABZ SaaS Platform Team`,
          referenceEntity: 'TENANT',
          referenceId: tenant.tenantId,
          idempotencyKey: `TRIAL_EXT_REJ_${request.requestId}`,
          metadata: {
            tenantId: tenant.tenantId,
            requestId: request.requestId,
            fleetName: tenant.name,
            rejectionReason,
            actionText: 'Choose Subscription Plan',
          },
        });
      }
    } catch (notifErr) {
      console.warn('[TrialExtensionService] Rejection email dispatch warning:', notifErr);
    }

    return res.status(200).json({
      success: true,
      message: `Trial extension request for ${tenant?.name || 'fleet'} has been rejected.`,
      data: request,
    });
  } catch (error: any) {
    try { await tx.rollback(); } catch {}
    console.error('Error rejecting trial extension request:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

/**
 * SuperAdmin: Grant trial extension directly to any fleet (Manual SuperAdmin Extension).
 * POST /api/admin/trial-management/:tenantId/extend
 */
export const manualExtendTrial = async (req: Request, res: Response) => {
  try {
    const { tenantId } = req.params;
    const { additionalDays, reason, adminNotes } = req.body;

    const days = parseInt(String(additionalDays), 10);
    if (!days || isNaN(days) || days <= 0 || days > 365) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid number of trial extension days (between 1 and 365).',
      });
    }

    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, message: 'Tenant not found.' });
    }

    const sub = await TenantSubscription.findOne({ where: { tenantId } });
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Subscription record not found for tenant.' });
    }

    if (sub.status === 'TRIALING' && !sub.trialStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Cannot extend trial before account activation. The 7-day free trial will automatically begin when the Fleet Admin sets their password.',
      });
    }

    const now = new Date();
    const previousExpiry = sub.trialEndsAt
      ? new Date(sub.trialEndsAt)
      : (sub.currentPeriodEnd
        ? new Date(sub.currentPeriodEnd)
        : (sub.trialStartDate
          ? new Date(new Date(sub.trialStartDate).getTime() + (sub.trialDurationDays || 7) * 24 * 60 * 60 * 1000)
          : now));

    // Authoritative Rule: New effective expiry = previous effective expiry + approved extension duration
    const newExpiry = new Date(previousExpiry.getTime() + days * 24 * 60 * 60 * 1000);
    const isExtendedExpiryValid = newExpiry.getTime() > now.getTime();
    const reviewer = resolveReviewerLabel(req);
    const extensionReason = reason ? String(reason).trim() : (adminNotes ? String(adminNotes).trim() : 'Free trial extension granted directly by SuperAdmin');

    // 1. Create audit record in TrialExtensionRequest
    const auditRecord = await TrialExtensionRequest.create({
      requestId: uuidv4(),
      tenantId,
      requestedDays: days,
      approvedDays: days,
      reason: extensionReason,
      status: 'APPROVED',
      requestedAt: now,
      reviewedBy: reviewer,
      reviewedAt: now,
      previousExpiry: previousExpiry,
      newExpiry,
      extensionType: 'MANUAL_SUPERADMIN',
      adminNotes: extensionReason,
    });

    // 2. Update TenantSubscription
    const currentHistory = Array.isArray(sub.trialExtensionHistory) ? sub.trialExtensionHistory : [];
    const newHistoryEntry = {
      requestId: auditRecord.requestId,
      extendedBy: reviewer,
      extendedAt: now,
      daysAdded: days,
      previousExpiry: previousExpiry,
      newExpiry,
      reason: extensionReason,
      extensionType: 'MANUAL_SUPERADMIN',
    };
    const newDuration = (Number(sub.trialDurationDays) || 7) + days;

    await sub.update({
      trialEndsAt: newExpiry,
      currentPeriodEnd: newExpiry,
      trialDurationDays: newDuration,
      trialExtensionHistory: [...currentHistory, newHistoryEntry],
      status: isExtendedExpiryValid ? 'TRIALING' : sub.status,
    });

    if (isExtendedExpiryValid) {
      await tenant.update({ status: 'TRIALING' });
    }

    // 3. Dispatch email notification to Fleet Admin
    try {
      if (tenant.contactEmail && tenant.contactEmail.includes('@')) {
        const formattedNewExpiry = newExpiry.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
        });

        await sendNotification({
          channel: 'EMAIL',
          recipient: tenant.contactEmail,
          templateCode: 'TRIAL_EXTENSION_APPROVED',
          subject: `CABZ – Your Free Trial Has Been Extended | ${days} Additional Days Granted`,
          body: `Dear ${tenant.name} Administrator,\n\n` +
            `The platform administrator has granted your fleet an additional ${days} days of Free Trial access.\n\n` +
            `TRIAL EXTENSION DETAILS:\n` +
            `• Fleet Name: ${tenant.name}\n` +
            `• Additional Days Granted: ${days} Days\n` +
            `• New Free Trial Expiry: ${formattedNewExpiry}\n` +
            `• Trial Status: FREE TRIAL ACTIVE\n\n` +
            `Your full operational access across CABZ is active.\n\n` +
            `Best regards,\nCABZ SaaS Platform Team`,
          referenceEntity: 'TENANT',
          referenceId: tenant.tenantId,
          idempotencyKey: `TRIAL_EXT_MAN_${auditRecord.requestId}`,
          metadata: {
            tenantId: tenant.tenantId,
            fleetName: tenant.name,
            approvedDays: String(days),
            newExpiry: formattedNewExpiry,
            actionText: 'Open Fleet Portal',
          },
        });
      }
    } catch (notifErr) {
      console.warn('[TrialExtensionService] Manual extension email dispatch warning:', notifErr);
    }

    return res.status(200).json({
      success: true,
      message: `Successfully extended trial by ${days} days for ${tenant.name}. New expiry is ${newExpiry.toLocaleDateString('en-IN')}.`,
      data: {
        tenantId,
        fleetName: tenant.name,
        previousExpiry: previousExpiry,
        newExpiry,
        daysAdded: days,
        originalTrialDays: 7,
        extendedTrialDays: newDuration - 7,
        totalTrialDays: newDuration,
        trialStatus: 'TRIAL_ACTIVE',
        auditRecord,
      },
    });
  } catch (error: any) {
    console.error('Error granting manual trial extension:', error);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};
