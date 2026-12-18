import React, { useState, useEffect } from 'react';
import {
  Lock,
  AlertTriangle,
  ShieldAlert,
  CreditCard,
  CheckCircle2,
  LogOut,
  Loader2,
  Sparkles,
  Clock,
  Send,
  Calendar,
  Check,
  XCircle,
} from 'lucide-react';
import axiosInstance from '../utils/axiosInstance';
import { showToast } from './AlertBox';

export interface TrialExtensionSummary {
  requestId?: string;
  requestedDays?: number;
  approvedDays?: number | null;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  reason?: string;
  adminNotes?: string | null;
  requestedAt?: string;
  reviewedAt?: string | null;
  previousExpiry?: string | null;
  newExpiry?: string | null;
  extensionType?: string | null;
}

export interface SubscriptionLockModalProps {
  isOpen: boolean;
  lockReason?: 'PAYMENT_PENDING' | 'EXPIRED' | 'SUSPENDED' | 'TRIAL_EXPIRED' | 'NONE';
  subscriptionStatus?: string;
  tenantName?: string;
  policyMinDays?: number;
  policyMaxDays?: number;
  planTier?: string | null;
  billingCycle?: string;
  payableAmount?: number;
  baseAmount?: number;
  taxAmount?: number;
  periodEnd?: string | null;
  message?: string;
  trialDetails?: {
    trialStatus?: string;
    tenantName?: string;
    currentPlan?: string;
    canRequestTrialExtension?: boolean;
    extensionUiStatus?: 'NONE' | 'PENDING' | 'REJECTED' | 'APPROVED' | 'EXTENDED_EXPIRED';
    policyBlockedReason?: string | null;
    approvedCyclesCount?: number;
    maxExtensionCycles?: number;
    policyMinDays?: number;
    policyMaxDays?: number;
    originalTrialDays?: number;
    extendedTrialDays?: number;
    totalTrialDays?: number;
    trialStartDate?: string | null;
    originalTrialExpiry?: string | null;
    currentTrialExpiry?: string | null;
    remainingDays?: number;
    remainingMs?: number;
    trialExtensionHistory?: any[];
    latestExtensionRequest?: TrialExtensionSummary | null;
    pendingExtensionRequest?: TrialExtensionSummary | null;
    rejectedExtensionRequest?: TrialExtensionSummary | null;
    approvedExtensionRequest?: TrialExtensionSummary | null;
  };
  onPaymentSuccess?: () => void;
}

interface PlanDefinition {
  tier: 'BASIC' | 'PRO' | 'ENTERPRISE';
  name: string;
  tagline: string;
  monthlyBase: number;
  annualBase: number;
  features: string[];
  popular?: boolean;
}

const AVAILABLE_PLANS: PlanDefinition[] = [
  {
    tier: 'BASIC',
    name: 'Starter Mobility',
    tagline: 'Ideal for small local fleet operators',
    monthlyBase: 299,
    annualBase: 3050,
    features: [
      'Up to 15 Active Vehicles',
      'Driver Management & Scheduling',
      'Trip Dispatching',
      'GST Invoicing & Receipts',
    ],
  },
  {
    tier: 'PRO',
    name: 'Growth Fleet Pro',
    tagline: 'Best for growing multi-city fleets',
    monthlyBase: 349,
    annualBase: 3560,
    features: [
      'Up to 50 Active Vehicles',
      'Live Tracking & Route Dispatch',
      'GST Invoicing & SMS Alerts',
      'Corporate Accounts Management',
    ],
    popular: true,
  },
  {
    tier: 'ENTERPRISE',
    name: 'Enterprise Mobility Suite',
    tagline: 'Unlimited power & corporate workflows',
    monthlyBase: 549,
    annualBase: 5600,
    features: [
      'Unlimited Vehicles & Drivers',
      'Priority Dispatch & VIP Queues',
      'Custom Reports & Audit Logs',
      '24/7 Dedicated Support SLA',
    ],
  },
];

const formatDateTime = (value?: string | null) => {
  if (!value) return 'Recently';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDateOnly = (value?: string | null) => {
  if (!value) return 'Expired';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const SubscriptionLockModal: React.FC<SubscriptionLockModalProps> = ({
  isOpen,
  lockReason = 'PAYMENT_PENDING',
  subscriptionStatus = 'PENDING_PAYMENT',
  tenantName: propTenantName,
  policyMinDays: propPolicyMinDays,
  policyMaxDays: propPolicyMaxDays,
  planTier = null,
  billingCycle = 'MONTHLY',
  periodEnd,
  message,
  trialDetails,
  onPaymentSuccess,
}) => {
  const isTrialExpired =
    subscriptionStatus === 'TRIAL_EXPIRED' ||
    lockReason === 'TRIAL_EXPIRED' ||
    trialDetails?.trialStatus === 'TRIAL_EXPIRED';
  const isExpired = lockReason === 'EXPIRED' && !isTrialExpired;
  const isSuspended = lockReason === 'SUSPENDED';

  const policyMinDays = trialDetails?.policyMinDays || propPolicyMinDays || 1;
  const policyMaxDays = trialDetails?.policyMaxDays || propPolicyMaxDays || 60;

  const resolvedTenantName =
    propTenantName ||
    trialDetails?.tenantName ||
    localStorage.getItem('tenantName') ||
    localStorage.getItem('fleetName') ||
    'Fleet Operator';
  const resolvedCurrentPlan =
    trialDetails?.currentPlan ||
    (!planTier || planTier === 'FREE_TRIAL' ? 'Free Trial' : planTier);
  const resolvedCurrentExpiry = trialDetails?.currentTrialExpiry || periodEnd || null;
  const formattedCurrentExpiry = resolvedCurrentExpiry
    ? new Date(resolvedCurrentExpiry).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : 'Expired';

  // Expired trial MUST NOT pre-select PRO before customer chooses a plan
  const initialPlanTier: 'BASIC' | 'PRO' | 'ENTERPRISE' | null =
    !isTrialExpired && planTier && ['BASIC', 'PRO', 'ENTERPRISE'].includes(planTier)
      ? (planTier as 'BASIC' | 'PRO' | 'ENTERPRISE')
      : null;

  const [selectedPlanTier, setSelectedPlanTier] = useState<'BASIC' | 'PRO' | 'ENTERPRISE' | null>(
    initialPlanTier
  );
  const [selectedCycle, setSelectedCycle] = useState<'MONTHLY' | 'ANNUAL'>(
    billingCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY'
  );
  const [processing, setProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Trial Extension Request State
  const [showExtensionForm, setShowExtensionForm] = useState(false);
  const [requestedDays, setRequestedDays] = useState<string>('7');
  const [extensionReason, setExtensionReason] = useState<string>('');
  const [submittingExtension, setSubmittingExtension] = useState(false);
  const [submittedPending, setSubmittedPending] = useState<TrialExtensionSummary | null>(null);
  const [fetchedCycleState, setFetchedCycleState] = useState<any>(null);
  const [localCycleBlocked, setLocalCycleBlocked] = useState<{
    status: 'REJECTED' | 'POLICY_BLOCKED';
    reason: string;
    rejectedRequest?: TrialExtensionSummary | null;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || trialDetails?.extensionUiStatus) return;
    let active = true;
    axiosInstance
      .get('/tenants/trial-extension/history')
      .then((res) => {
        if (!active || !res.data?.success) return;
        if (res.data.data?.cycleState) {
          setFetchedCycleState(res.data.data.cycleState);
        } else {
          const reqs = res.data.data?.requests;
          if (Array.isArray(reqs) && reqs.length > 0) {
            setFetchedCycleState({
              extensionUiStatus: reqs[0].status,
              canRequestTrialExtension: reqs[0].status !== 'PENDING' && reqs[0].status !== 'REJECTED',
              pendingRequest: reqs[0].status === 'PENDING' ? reqs[0] : null,
              rejectedRequest: reqs[0].status === 'REJECTED' ? reqs[0] : null,
              approvedRequest: reqs[0].status === 'APPROVED' ? reqs[0] : null,
              latestRequest: reqs[0],
            });
          }
        }
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      active = false;
    };
  }, [isOpen, trialDetails?.extensionUiStatus]);

  // Reset transient rejection lock if backend reports eligibility changed
  useEffect(() => {
    if (trialDetails?.extensionUiStatus && trialDetails.extensionUiStatus !== 'REJECTED') {
      setLocalCycleBlocked(null);
    }
  }, [trialDetails?.extensionUiStatus]);

  // Resolve exact 5-case Trial Extension UI status cleanly
  const derivedUiStatus: 'NONE' | 'PENDING' | 'REJECTED' | 'APPROVED' | 'EXTENDED_EXPIRED' =
    submittedPending
      ? 'PENDING'
      : localCycleBlocked?.status === 'REJECTED'
      ? 'REJECTED'
      : trialDetails?.extensionUiStatus ||
        fetchedCycleState?.extensionUiStatus ||
        (trialDetails?.pendingExtensionRequest || trialDetails?.latestExtensionRequest?.status === 'PENDING'
          ? 'PENDING'
          : trialDetails?.latestExtensionRequest?.status === 'REJECTED'
          ? 'REJECTED'
          : trialDetails?.latestExtensionRequest?.status === 'APPROVED'
          ? trialDetails?.trialStatus === 'TRIAL_ACTIVE'
            ? 'APPROVED'
            : 'EXTENDED_EXPIRED'
          : 'NONE');

  const activePending =
    submittedPending ||
    trialDetails?.pendingExtensionRequest ||
    fetchedCycleState?.pendingRequest ||
    (derivedUiStatus === 'PENDING' ? trialDetails?.latestExtensionRequest : null);

  const rejectedRequest =
    derivedUiStatus === 'REJECTED'
      ? localCycleBlocked?.rejectedRequest ||
        trialDetails?.rejectedExtensionRequest ||
        fetchedCycleState?.rejectedRequest ||
        (trialDetails?.latestExtensionRequest?.status === 'REJECTED'
          ? trialDetails.latestExtensionRequest
          : null)
      : null;

  const approvedRequest =
    derivedUiStatus === 'APPROVED' || derivedUiStatus === 'EXTENDED_EXPIRED'
      ? trialDetails?.approvedExtensionRequest ||
        fetchedCycleState?.approvedRequest ||
        (trialDetails?.latestExtensionRequest?.status === 'APPROVED'
          ? trialDetails.latestExtensionRequest
          : null)
      : null;

  const isBaseAccountEligible = isTrialExpired || isExpired || !planTier || planTier === 'FREE_TRIAL';
  const backendCanRequest =
    trialDetails?.canRequestTrialExtension !== undefined
      ? trialDetails.canRequestTrialExtension
      : fetchedCycleState?.canRequestTrialExtension !== undefined
      ? fetchedCycleState.canRequestTrialExtension
      : isBaseAccountEligible;

  const canShowRequestExtensionButton =
    !isSuspended &&
    !localCycleBlocked &&
    !activePending &&
    derivedUiStatus !== 'PENDING' &&
    derivedUiStatus !== 'REJECTED' &&
    derivedUiStatus !== 'APPROVED' &&
    Boolean(backendCanRequest);

  const policyBlockedReason =
    localCycleBlocked?.reason ||
    trialDetails?.policyBlockedReason ||
    fetchedCycleState?.policyBlockedReason ||
    null;

  // Strictly non-dismissible: Prevent Esc key closing
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Dynamic calculation based strictly on selected plan and cycle (no GST added to SaaS plans)
  const selectedPlan = AVAILABLE_PLANS.find((p) => p.tier === selectedPlanTier) || null;
  const computedBase = selectedPlan
    ? selectedCycle === 'ANNUAL'
      ? selectedPlan.annualBase
      : selectedPlan.monthlyBase
    : 0;
  const computedTotal = Math.round(computedBase * 100) / 100;
  const annualGrossSavings = selectedPlan && selectedCycle === 'ANNUAL'
    ? Math.max(0, selectedPlan.monthlyBase * 12 - selectedPlan.annualBase)
    : 0;

  const title = isTrialExpired
    ? 'Free Trial Expired'
    : isExpired
    ? 'Subscription Expired'
    : isSuspended
    ? 'Subscription Suspended'
    : 'Subscription Required';

  const defaultExplanation = isTrialExpired
    ? 'Your Free Trial period has ended. Operational access (dispatch, vehicle tracking, driver allocation, and invoicing) is paused until you upgrade to a paid plan or receive an approved trial extension.'
    : isExpired
    ? 'Your subscription period has ended. Access to dashboard management, vehicle tracking, dispatching, and invoicing is paused until renewal.'
    : isSuspended
    ? 'Your fleet subscription is currently suspended or canceled. Please renew your plan to reactivate full operational access.'
    : 'Your fleet registration application has been approved! Select your subscription plan below to activate your fleet dashboard.';

  const handlePayNow = async () => {
    if (!selectedPlanTier) {
      showToast('Please select a subscription plan tier before proceeding.', 'error');
      return;
    }

    setProcessing(true);
    setPaymentError(null);

    try {
      const checkoutRes = await axiosInstance.post('/tenants/subscription/checkout', {
        planTier: selectedPlanTier,
        billingCycle: selectedCycle,
        paymentMethod: 'GATEWAY',
      });

      const invData =
        checkoutRes.data?.data?.invoice || checkoutRes.data?.invoice || checkoutRes.data?.data;
      const invoiceId = invData?.subscriptionInvoiceId || invData?.id;

      if (!invoiceId) {
        throw new Error('Failed to initiate subscription checkout invoice.');
      }

      const verifyRes = await axiosInstance.post('/tenants/subscription/verify-payment', {
        subscriptionInvoiceId: invoiceId,
        isSimulated: true,
        isTestMode: true,
        transactionReference: `TXN_CABZ_${Date.now()}_${Math.random()
          .toString(36)
          .substring(7)
          .toUpperCase()}`,
      });

      if (verifyRes.data?.success) {
        showToast(
          `Payment verified successfully for ${selectedPlan?.name}! Official receipt with PDF has been sent to your registered email.`,
          'success'
        );
        if (onPaymentSuccess) {
          onPaymentSuccess();
        } else {
          window.location.reload();
        }
      } else {
        throw new Error(verifyRes.data?.message || 'Payment verification failed.');
      }
    } catch (err: any) {
      console.error('Subscription payment error:', err);
      const errMsg =
        err.response?.data?.message || err.message || 'Payment processing failed. Please try again.';
      setPaymentError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmitExtensionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extensionReason.trim() || extensionReason.trim().length < 5) {
      showToast(
        'Please provide a reason / justification for the trial extension (min 5 characters).',
        'error'
      );
      return;
    }

    const trimmedDays = requestedDays.trim();
    let parsedDays: number | undefined;
    if (trimmedDays !== '') {
      parsedDays = parseInt(trimmedDays, 10);
      if (
        isNaN(parsedDays) ||
        !Number.isInteger(parsedDays) ||
        parsedDays < policyMinDays ||
        parsedDays > policyMaxDays
      ) {
        showToast(
          `Requested extension days must be between ${policyMinDays} and ${policyMaxDays} days.`,
          'error'
        );
        return;
      }
    }

    setSubmittingExtension(true);
    try {
      const payload: Record<string, any> = {
        reason: extensionReason.trim(),
      };
      if (parsedDays !== undefined) {
        payload.requestedDays = parsedDays;
      }

      const res = await axiosInstance.post('/subscriptions/trial-extension/request', payload);

      if (res.data?.success) {
        const finalDays = res.data.data?.requestedDays || parsedDays || 7;
        showToast(
          res.data.message ||
            `Extension request for ${finalDays} additional free trial days submitted!`,
          'success'
        );
        setSubmittedPending({
          requestId: res.data.data?.requestId,
          requestedDays: finalDays,
          reason: extensionReason.trim(),
          requestedAt: res.data.data?.requestedAt || new Date().toISOString(),
          status: 'PENDING',
        });
        setShowExtensionForm(false);
      }
    } catch (err: any) {
      const code = err.response?.data?.code;
      const errMsg =
        err.response?.data?.message || 'Failed to submit trial extension request.';

      if (code === 'TRIAL_EXTENSION_REJECTED_SAME_CYCLE') {
        setLocalCycleBlocked({
          status: 'REJECTED',
          reason: errMsg,
          rejectedRequest: err.response?.data?.data?.rejectedRequest || null,
        });
        setShowExtensionForm(false);
      } else if (code === 'TRIAL_EXTENSION_POLICY_BLOCKED') {
        setLocalCycleBlocked({
          status: 'POLICY_BLOCKED',
          reason: errMsg,
        });
        setShowExtensionForm(false);
      }

      showToast(errMsg, 'error');
    } finally {
      setSubmittingExtension(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = '/login';
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-hidden select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        data-testid="subscription-lock-panel"
        className="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl max-w-6xl w-full max-h-[94vh] flex flex-col overflow-hidden transform transition-all animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Compact Rectangular Header Bar */}
        <div className="shrink-0 bg-gradient-to-r from-[#17171D] via-[#241F3A] to-[#17171D] px-4 py-2.5 sm:px-5 sm:py-3 text-white border-b-4 border-[#5B3DF5]">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#5B3DF5] text-white flex items-center justify-center shadow-md shrink-0">
                {isTrialExpired ? (
                  <Clock size={18} />
                ) : isExpired ? (
                  <AlertTriangle size={18} />
                ) : isSuspended ? (
                  <ShieldAlert size={18} />
                ) : (
                  <Lock size={18} />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-extrabold px-2 py-0.2 rounded-full bg-[#5B3DF5]/30 text-[#DE8A66] border border-[#5B3DF5]/50 uppercase tracking-wider">
                    CABZ SaaS Entitlement
                  </span>
                  <span
                    className={`text-[9px] font-bold px-2 py-0.2 rounded-full uppercase tracking-wider ${
                      isTrialExpired || isExpired
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : isSuspended
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {isTrialExpired ? 'FREE TRIAL EXPIRED' : subscriptionStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-white mt-0.5 truncate">
                  {title} — {resolvedTenantName}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 shrink-0">
              <div>
                <span className="text-[9px] uppercase text-gray-400 block font-semibold">Current Plan</span>
                <span className="font-bold text-white">{resolvedCurrentPlan}</span>
              </div>
              <div className="w-px h-5 bg-white/15 hidden sm:block" />
              <div>
                <span className="text-[9px] uppercase text-gray-400 block font-semibold">Expiry Date</span>
                <span className="font-bold text-rose-300">{formattedCurrentExpiry}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Multi-Column Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
            {/* LEFT COLUMN (7 cols on Desktop): Status, Trial Extension State, Plan Selection */}
            <div className="lg:col-span-7 space-y-2.5">
              {/* Concise Explanation */}
              <div className="bg-[#F7F7FB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[11px] sm:text-xs text-[#5C5752] leading-snug">
                {message || defaultExplanation}
              </div>

              {/* ================================================================= */}
              {/* FREE TRIAL EXTENSION STATUS ENGINE (EXACT 5-CASE VISIBILITY)       */}
              {/* ================================================================= */}

              {/* Case B: Pending Extension Request */}
              {derivedUiStatus === 'PENDING' && activePending && (
                <div
                  data-testid="extension-status-pending"
                  className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 flex items-start gap-2.5 text-amber-900"
                >
                  <Clock size={15} className="shrink-0 text-amber-600 mt-0.5" />
                  <div className="text-[11px] space-y-0.5 flex-1">
                    <div className="font-bold text-amber-950 flex items-center justify-between gap-2 flex-wrap">
                      <span>Extension Request Pending</span>
                      <span className="px-2 py-0.2 rounded-full bg-amber-200 text-amber-900 text-[9px] font-extrabold uppercase">
                        Pending Review
                      </span>
                    </div>
                    <p className="text-amber-800 leading-snug">
                      Requested <strong>{activePending.requestedDays} additional free trial days</strong> (submitted {formatDateTime(activePending.requestedAt)}).
                      {activePending.reason ? ` Reason: "${activePending.reason}"` : ''}
                    </p>
                  </div>
                </div>
              )}

              {/* Case C: Rejected Extension Request (Same Trial Cycle Locked) */}
              {derivedUiStatus === 'REJECTED' && (
                <div
                  data-testid="extension-status-rejected"
                  className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 flex items-start gap-2.5 text-rose-900"
                >
                  <XCircle size={15} className="shrink-0 text-rose-600 mt-0.5" />
                  <div className="text-[11px] space-y-0.5 flex-1">
                    <div className="font-bold text-rose-950 flex items-center justify-between gap-2 flex-wrap">
                      <span>Extension Request Rejected</span>
                      <span className="px-2 py-0.2 rounded-full bg-rose-200 text-rose-900 text-[9px] font-extrabold uppercase">
                        Rejected
                      </span>
                    </div>
                    {rejectedRequest?.adminNotes ? (
                      <p className="text-rose-800 leading-snug">
                        <strong>Rejection Reason:</strong> {rejectedRequest.adminNotes}
                      </p>
                    ) : policyBlockedReason ? (
                      <p className="text-rose-800 leading-snug">{policyBlockedReason}</p>
                    ) : null}
                    <p className="text-[10px] text-rose-700 leading-snug">
                      Resubmission is blocked for this trial cycle. Select a paid plan on the right to restore access immediately.
                    </p>
                  </div>
                </div>
              )}

              {/* Case D: Approved & Active Extension */}
              {derivedUiStatus === 'APPROVED' && approvedRequest && (
                <div
                  data-testid="extension-status-approved"
                  className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5 flex items-start gap-2.5 text-emerald-900"
                >
                  <CheckCircle2 size={15} className="shrink-0 text-emerald-600 mt-0.5" />
                  <div className="text-[11px] space-y-0.5 flex-1">
                    <div className="font-bold text-emerald-950 flex items-center justify-between gap-2 flex-wrap">
                      <span>Trial Extension Approved</span>
                      <span className="px-2 py-0.2 rounded-full bg-emerald-200 text-emerald-900 text-[9px] font-extrabold uppercase">
                        Active
                      </span>
                    </div>
                    <p className="text-emerald-800">
                      Super Admin granted <strong>+{approvedRequest.approvedDays || approvedRequest.requestedDays} days</strong>. New expiry:{' '}
                      <strong>{formatDateOnly(approvedRequest.newExpiry || resolvedCurrentExpiry)}</strong>.
                    </p>
                  </div>
                </div>
              )}

              {/* Case E: Extended Trial Expired Again */}
              {derivedUiStatus === 'EXTENDED_EXPIRED' && (
                <div
                  data-testid="extension-status-extended-expired"
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-700 flex items-start gap-2"
                >
                  <Clock size={14} className="shrink-0 text-slate-500 mt-0.5" />
                  <div className="leading-snug">
                    <span className="font-bold text-slate-900">Previous Extended Trial Expired:</span> Ended{' '}
                    <strong>{formatDateOnly(approvedRequest?.newExpiry || resolvedCurrentExpiry)}</strong>.
                    {!canShowRequestExtensionButton && policyBlockedReason
                      ? ` ${policyBlockedReason}`
                      : ' Choose a paid plan or submit a fresh extension request.'}
                  </div>
                </div>
              )}

              {/* Case A & Eligible Case E: Request Form or CTA */}
              {showExtensionForm ? (
                <form
                  onSubmit={handleSubmitExtensionRequest}
                  className="bg-indigo-50/75 border border-indigo-200 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-indigo-950">
                      <Calendar size={14} className="text-indigo-600" />
                      <span>Request Free Trial Extension</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExtensionForm(false)}
                      className="text-[11px] text-gray-500 hover:text-gray-800 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white border border-indigo-100 rounded-md p-2 text-[10px]">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-gray-400 block">Tenant</span>
                      <span className="font-bold text-gray-900 truncate block">{resolvedTenantName}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-gray-400 block">Current Plan</span>
                      <span className="font-bold text-gray-900">{resolvedCurrentPlan}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-gray-400 block">Expiry Date</span>
                      <span className="font-semibold text-rose-600">{formatDateOnly(resolvedCurrentExpiry)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-bold text-gray-400 block">Status</span>
                      <span className="font-bold text-rose-700 uppercase">
                        {subscriptionStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-gray-700 mr-1">Days ({policyMinDays}–{policyMaxDays}):</span>
                    {[3, 7, 14, 15].map((d) => (
                      <button
                        type="button"
                        key={d}
                        onClick={() => setRequestedDays(String(d))}
                        className={`px-2 py-0.5 text-[11px] font-bold rounded border transition ${
                          parseInt(requestedDays, 10) === d
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        +{d}d
                      </button>
                    ))}
                    <input
                      type="number"
                      min={policyMinDays}
                      max={policyMaxDays}
                      value={requestedDays}
                      onChange={(e) => setRequestedDays(e.target.value)}
                      placeholder="7"
                      className="w-16 text-[11px] p-0.5 rounded border border-gray-300 text-center font-bold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      rows={1}
                      value={extensionReason}
                      onChange={(e) => setExtensionReason(e.target.value)}
                      placeholder="Reason for extension (min 5 characters)..."
                      className="flex-1 text-[11px] p-1.5 rounded-md border border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      required
                    />
                    <button
                      type="submit"
                      disabled={submittingExtension}
                      data-testid="submit-extension-request-btn"
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
                    >
                      {submittingExtension ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <Send size={12} />
                          <span>Submit Request</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                canShowRequestExtensionButton && (
                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-[11px] font-bold text-indigo-950">Need more time on your Free Trial?</h4>
                      <p className="text-[10px] text-indigo-700 leading-snug">
                        Request a trial extension from Super Admin while finalizing your subscription plan.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="request-free-trial-extension-btn"
                      onClick={() => setShowExtensionForm(true)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs transition shrink-0 whitespace-nowrap"
                    >
                      Request Free Trial Extension
                    </button>
                  </div>
                )
              )}

              {/* Plan Selection Header & Billing Frequency Toggle */}
              <div className="space-y-2 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-[#17171D] uppercase tracking-wider flex items-center gap-1">
                      <Sparkles size={13} className="text-[#5B3DF5]" />
                      Select Your Subscription Plan
                    </h3>
                    <p className="text-[10px] text-[#7A7570]">
                      {selectedPlanTier
                        ? `Selected: ${selectedPlan?.name}`
                        : 'Choose an eligible plan below'}
                    </p>
                  </div>

                  {/* Monthly / Annual Toggle */}
                  <div className="inline-flex items-center p-0.5 bg-gray-100 rounded-lg border border-gray-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setSelectedCycle('MONTHLY')}
                      className={`px-2.5 py-1 rounded-md transition ${
                        selectedCycle === 'MONTHLY'
                          ? 'bg-white text-[#17171D] shadow-xs'
                          : 'text-gray-500 hover:text-gray-900'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCycle('ANNUAL')}
                      className={`px-2.5 py-1 rounded-md transition flex items-center gap-1 ${
                        selectedCycle === 'ANNUAL'
                          ? 'bg-[#5B3DF5] text-white shadow-xs'
                          : 'text-gray-500 hover:text-gray-900'
                      }`}
                    >
                      <span>Annual</span>
                      <span className="text-[9px] px-1 py-0.2 bg-emerald-500 text-white rounded-full font-black">
                        -15%
                      </span>
                    </button>
                  </div>
                </div>

                {/* Interactive 3-Plan Selection Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {AVAILABLE_PLANS.map((plan) => {
                    const isSelected = selectedPlanTier === plan.tier;
                    const price =
                      selectedCycle === 'ANNUAL' ? plan.annualBase : plan.monthlyBase;
                    const cycleText = selectedCycle === 'ANNUAL' ? '/yr' : '/mo';

                    return (
                      <div
                        key={plan.tier}
                        data-testid={`plan-card-${plan.tier.toLowerCase()}`}
                        onClick={() => setSelectedPlanTier(plan.tier)}
                        className={`relative rounded-xl p-2.5 sm:p-3 border-2 cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'border-[#5B3DF5] bg-[#5B3DF5]/5 shadow-sm shadow-[#5B3DF5]/15 ring-1 ring-[#5B3DF5]/20'
                            : 'border-[#E5E7EB] bg-white hover:border-gray-300 hover:bg-gray-50/50'
                        }`}
                      >
                        {plan.popular && (
                          <span className="absolute -top-2 right-2.5 px-1.5 py-0.2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[8px] font-black uppercase tracking-wider shadow-xs">
                            Most Popular
                          </span>
                        )}

                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold text-[#17171D] uppercase">
                              {plan.tier}
                            </span>
                            <div
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                isSelected
                                  ? 'border-[#5B3DF5] bg-[#5B3DF5] text-white'
                                  : 'border-gray-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check size={9} strokeWidth={3} />}
                            </div>
                          </div>

                          <h4 className="text-xs font-bold text-[#17171D] mt-0.5 leading-snug">
                            {plan.name}
                          </h4>
                          <p className="text-[10px] text-[#7A7570] line-clamp-1 mt-0.5">
                            {plan.tagline}
                          </p>

                          <div className="mt-1.5">
                            <span className="text-lg font-black text-[#17171D]">
                              ₹{price.toLocaleString('en-IN')}
                            </span>
                            <span className="text-[10px] text-[#7A7570] font-semibold">
                              {cycleText}
                            </span>
                          </div>
                        </div>

                        <ul className="mt-2 pt-1.5 border-t border-gray-100 space-y-0.5 text-[10px] text-[#5C5752]">
                          {plan.features.slice(0, 3).map((feat, idx) => (
                            <li key={idx} className="flex items-center gap-1">
                              <CheckCircle2 size={9} className="text-emerald-600 shrink-0" />
                              <span className="line-clamp-1">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (5 cols on Desktop): Compact Rectangular Order Summary & Actions */}
            <div className="lg:col-span-5 space-y-2.5 lg:sticky lg:top-0">
              {/* Plan Pricing Summary */}
              <div className="bg-[#F7F7FB] border border-[#E5E7EB] rounded-xl p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-start justify-between pb-2 border-b border-[#E5E7EB] gap-2">
                  <div>
                    <span className="text-[9px] font-bold uppercase text-[#7A7570] tracking-wider">
                      Selected Plan
                    </span>
                    <h4 className="text-sm font-extrabold text-[#17171D] flex items-center gap-1 mt-0.5">
                      <Sparkles size={13} className="text-[#5B3DF5]" />
                      {selectedPlan ? selectedPlan.name : 'No Plan Selected'}
                    </h4>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[9px] font-bold uppercase text-[#7A7570] tracking-wider">
                      Billing Frequency
                    </span>
                    <p className="text-xs font-bold text-[#17171D] capitalize mt-0.5">
                      {selectedCycle.toLowerCase()}
                    </p>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-[#5C5752]">
                  <div className="flex justify-between py-0.5">
                    <span>Selected Plan Price:</span>
                    <span className="font-semibold text-[#17171D]">
                      {selectedPlan
                        ? `₹${computedBase.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                        : '₹0.00 (Select a plan)'}
                    </span>
                  </div>
                  {annualGrossSavings > 0 && (
                    <div className="flex justify-between py-0.5 text-emerald-700 font-semibold">
                      <span>Annual Discount (15%):</span>
                      <span>- ₹{annualGrossSavings.toLocaleString('en-IN')} saved</span>
                    </div>
                  )}
                  {periodEnd && (
                    <div className="flex justify-between py-0.5 text-rose-600 font-semibold">
                      <span>Expired On:</span>
                      <span>
                        {new Date(periodEnd).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-[#17171D] tracking-wider">
                      Total Amount Payable
                    </span>
                    <p className="text-[10px] text-[#7A7570]">
                      {selectedPlan
                        ? selectedCycle === 'ANNUAL'
                          ? 'Annual Billing Cycle'
                          : 'Monthly Billing Cycle'
                        : 'Choose plan on left'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      data-testid="total-amount-payable"
                      className="text-xl sm:text-2xl font-black text-[#5B3DF5] tracking-tight"
                    >
                      ₹{computedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {paymentError && (
                  <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-red-700 text-[11px] flex items-center gap-1.5">
                    <AlertTriangle size={14} className="shrink-0 text-red-500" />
                    <span>{paymentError}</span>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="space-y-1.5 pt-0.5">
                  <button
                    type="button"
                    data-testid="activate-paid-plan-btn"
                    onClick={handlePayNow}
                    disabled={!selectedPlanTier || processing}
                    className={`w-full py-2.5 px-3 rounded-lg font-extrabold text-xs sm:text-[13px] text-white transition-all flex items-center justify-center gap-1.5 ${
                      !selectedPlanTier || processing
                        ? 'bg-gray-400 cursor-not-allowed opacity-70'
                        : 'bg-[#5B3DF5] hover:bg-[#4326C6] active:scale-[0.99] shadow-md shadow-[#5B3DF5]/30 cursor-pointer'
                    }`}
                  >
                    {processing ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Processing Secure Payment...</span>
                      </>
                    ) : !selectedPlanTier ? (
                      <>
                        <CreditCard size={15} />
                        <span>Please Select a Plan to Continue</span>
                      </>
                    ) : (
                      <>
                        <CreditCard size={15} />
                        <span>
                          Activate {selectedPlan?.name} — ₹
                          {computedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={processing}
                    className="w-full py-1.5 rounded-lg font-semibold text-[11px] text-[#7A7570] hover:text-[#17171D] hover:bg-gray-200/70 transition flex items-center justify-center gap-1.5"
                  >
                    <LogOut size={13} />
                    <span>Sign Out of Operator Account</span>
                  </button>
                </div>
              </div>

              {/* Compact Value Checklist */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5 space-y-1 text-[11px] text-emerald-900">
                <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 size={13} /> Paid Subscription Activation Includes:
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-0.5 text-[10px] text-emerald-800 pl-4 list-disc">
                  <li>Full Fleet &amp; Driver Management</li>
                  <li>Live Trip Tracking &amp; Dispatch</li>
                  <li>Official PDF Receipt &amp; History</li>
                  <li>24/7 Automated Customer SMS</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionLockModal;
