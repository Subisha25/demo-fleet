import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  X,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import axiosInstance from '../utils/axiosInstance';
import { showToast } from './AlertBox';

export interface TrialExtensionRequestItem {
  requestId: string;
  tenantId: string;
  tenantName?: string;
  currentPlan?: string;
  currentTrialExpiry?: string | null;
  subscriptionStatus?: string;
  requestedDays: number;
  approvedDays: number | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  previousExpiry: string;
  newExpiry: string | null;
  extensionType: 'REQUEST_APPROVED' | 'MANUAL_SUPERADMIN' | 'REJECTED' | null;
  adminNotes: string | null;
  policyMinDays?: number;
  policyMaxDays?: number;
  tenant?: {
    tenantId: string;
    name: string;
    displayName?: string;
    code?: string;
    slug?: string;
    contactEmail?: string;
    contactPhone?: string;
    legalName?: string;
    status?: string;
    planTier?: string | null;
  };
}

interface TrialExtensionRequestsPanelProps {
  defaultStatusFilter?: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
  onActionComplete?: () => void;
  hideContainerCard?: boolean;
}

const formatFullDate = (dateStr?: string | Date | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const formatDateTime = (dateStr?: string | Date | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const TrialExtensionRequestsPanel: React.FC<TrialExtensionRequestsPanelProps> = ({
  defaultStatusFilter = 'ALL',
  onActionComplete,
  hideContainerCard = false,
}) => {
  const [requests, setRequests] = useState<TrialExtensionRequestItem[]>([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [policyLimits, setPolicyLimits] = useState({ minDays: 1, maxDays: 60 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>(defaultStatusFilter);
  const [searchQuery, setSearchQuery] = useState('');

  const [detailsModal, setDetailsModal] = useState<TrialExtensionRequestItem | null>(null);

  const [approveModal, setApproveModal] = useState<{
    open: boolean;
    request: TrialExtensionRequestItem | null;
    approvedDays: string;
    adminNotes: string;
    submitting: boolean;
  }>({
    open: false,
    request: null,
    approvedDays: '7',
    adminNotes: '',
    submitting: false,
  });

  const [rejectModal, setRejectModal] = useState<{
    open: boolean;
    request: TrialExtensionRequestItem | null;
    reason: string;
    submitting: boolean;
  }>({
    open: false,
    request: null,
    reason: '',
    submitting: false,
  });

  const loadRequests = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/tenants/admin/trial-extensions?status=${statusFilter}`);
      if (res.data?.success) {
        const data = res.data.data || {};
        setRequests(Array.isArray(data.requests) ? data.requests : []);
        if (data.counts) {
          setCounts(data.counts);
        }
        if (data.policyMaxDays || res.data.policyMaxDays) {
          setPolicyLimits({
            minDays: data.policyMinDays || res.data.policyMinDays || 1,
            maxDays: data.policyMaxDays || res.data.policyMaxDays || 60,
          });
        }
      }
    } catch (err: any) {
      console.error('Failed to load trial extension requests:', err);
      showToast(err?.response?.data?.message || 'Unable to load trial extension requests.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [statusFilter]);

  const filteredRequests = requests.filter((r) => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return true;
    const name = (r.tenantName || r.tenant?.displayName || r.tenant?.name || '').toLowerCase();
    const id = (r.tenantId || '').toLowerCase();
    const email = (r.tenant?.contactEmail || '').toLowerCase();
    const reason = (r.reason || '').toLowerCase();
    return name.includes(term) || id.includes(term) || email.includes(term) || reason.includes(term);
  });

  // Live calculation for Approve modal preview
  const parsedApproveDays = parseInt(approveModal.approvedDays, 10);
  const isApproveDaysValid =
    !isNaN(parsedApproveDays) &&
    Number.isInteger(parsedApproveDays) &&
    parsedApproveDays >= policyLimits.minDays &&
    parsedApproveDays <= policyLimits.maxDays;

  const baseExpiryForApprove = approveModal.request
    ? new Date(approveModal.request.currentTrialExpiry || approveModal.request.previousExpiry)
    : null;
  const validBaseExpiry =
    baseExpiryForApprove && !isNaN(baseExpiryForApprove.getTime()) ? baseExpiryForApprove : null;
  const calculatedNewExpiry =
    validBaseExpiry && isApproveDaysValid
      ? new Date(validBaseExpiry.getTime() + parsedApproveDays * 24 * 60 * 60 * 1000)
      : null;
  const willRestoreAccess = Boolean(
    calculatedNewExpiry && calculatedNewExpiry.getTime() > Date.now()
  );

  const handleConfirmApprove = async () => {
    if (!approveModal.request) return;
    if (!isApproveDaysValid) {
      showToast(
        `Approved extension days must be between ${policyLimits.minDays} and ${policyLimits.maxDays} days.`,
        'error'
      );
      return;
    }

    setApproveModal((prev) => ({ ...prev, submitting: true }));
    try {
      const res = await axiosInstance.post(
        `/tenants/admin/trial-extensions/${approveModal.request.requestId}/approve`,
        {
          approvedDays: parsedApproveDays,
          adminNotes: approveModal.adminNotes.trim(),
        }
      );
      if (res.data?.success) {
        showToast(res.data.message || 'Trial extension approved successfully.', 'success');
        setApproveModal({
          open: false,
          request: null,
          approvedDays: '7',
          adminNotes: '',
          submitting: false,
        });
        await loadRequests();
        onActionComplete?.();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to approve extension request.', 'error');
      setApproveModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModal.request) return;
    if (!rejectModal.reason.trim() || rejectModal.reason.trim().length < 5) {
      showToast('Please provide a clear rejection reason (minimum 5 characters).', 'error');
      return;
    }

    setRejectModal((prev) => ({ ...prev, submitting: true }));
    try {
      const res = await axiosInstance.post(
        `/tenants/admin/trial-extensions/${rejectModal.request.requestId}/reject`,
        {
          reason: rejectModal.reason.trim(),
        }
      );
      if (res.data?.success) {
        showToast(res.data.message || 'Trial extension request rejected.', 'success');
        setRejectModal({ open: false, request: null, reason: '', submitting: false });
        await loadRequests();
        onActionComplete?.();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to reject extension request.', 'error');
      setRejectModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const content = (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200">
            <FileText size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
                Free Trial Extension Requests
              </h3>
              {counts.pending > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold uppercase">
                  {counts.pending} Pending
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Review fleet trial extension requests, inspect justification, and approve or reject within policy ({policyLimits.minDays}–{policyLimits.maxDays} days).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter extension request status"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses ({counts.total})</option>
            <option value="PENDING">Pending ({counts.pending})</option>
            <option value="APPROVED">Approved ({counts.approved})</option>
            <option value="REJECTED">Rejected ({counts.rejected})</option>
          </select>

          <div className="relative w-full sm:w-48">
            <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tenant, ID, reason..."
              className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 size={15} className="animate-spin text-indigo-600" />
            <span>Loading free trial extension requests...</span>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Clock size={28} className="mx-auto text-slate-300 mb-1.5" />
            <p className="text-xs font-bold text-slate-700">No free trial extension requests</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {statusFilter === 'PENDING'
                ? 'All pending trial extension requests have been reviewed.'
                : 'No extension requests match your current filter.'}
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500 bg-slate-50">
                <th className="py-2 px-2.5">Tenant Name</th>
                <th className="py-2 px-2.5">Tenant ID</th>
                <th className="py-2 px-2.5">Plan</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Trial Expiry</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Requested On</th>
                <th className="py-2 px-2.5 max-w-[180px]">Reason</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Days</th>
                <th className="py-2 px-2.5">Status</th>
                <th className="py-2 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.map((r) => (
                <tr key={r.requestId} className="hover:bg-indigo-50/30 transition">
                  <td className="py-2 px-2.5">
                    <div className="font-bold text-slate-900">
                      {r.tenantName || r.tenant?.displayName || r.tenant?.name || 'Fleet Operator'}
                    </div>
                    {r.tenant?.contactEmail && (
                      <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Mail size={10} className="text-slate-400" />
                        <span className="truncate max-w-[160px]">{r.tenant.contactEmail}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-2 px-2.5 font-mono text-[10px] text-slate-600">
                    <span className="block max-w-[100px] truncate" title={r.tenantId}>{r.tenantId}</span>
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 font-semibold text-[10px]">
                      {r.currentPlan === 'FREE_TRIAL' || !r.currentPlan ? 'Free Trial' : r.currentPlan}
                    </span>
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap font-semibold text-slate-700 text-[11px]">
                    {formatFullDate(r.currentTrialExpiry || r.previousExpiry)}
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap text-slate-600 text-[11px]">
                    {formatDateTime(r.requestedAt)}
                  </td>

                  <td className="py-2 px-2.5 max-w-[180px] text-slate-700">
                    <p className="line-clamp-2 leading-snug text-[11px]" title={r.reason}>
                      {r.reason}
                    </p>
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                      +{r.requestedDays}d
                    </span>
                    {r.approvedDays ? (
                      <div className="text-[10px] text-emerald-700 font-bold mt-0.5">
                        App: +{r.approvedDays}d
                      </div>
                    ) : null}
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider border ${
                        r.status === 'PENDING'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : r.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>

                  <td className="py-2 px-2.5 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailsModal(r)}
                        className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition flex items-center gap-1"
                      >
                        <Eye size={11} />
                        <span>Details</span>
                      </button>

                      {r.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setApproveModal({
                                open: true,
                                request: r,
                                approvedDays: String(r.requestedDays || 7),
                                adminNotes: '',
                                submitting: false,
                              })
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-xs"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRejectModal({
                                open: true,
                                request: r,
                                reason: '',
                                submitting: false,
                              })
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-300 hover:bg-rose-100 transition"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* VIEW DETAILS MODAL */}
      {detailsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold">Trial Extension Request Details</h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Request ID: {detailsModal.requestId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsModal(null)}
                className="text-slate-300 hover:text-white p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Tenant Name</span>
                  <span className="font-bold text-slate-900">
                    {detailsModal.tenantName || detailsModal.tenant?.name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Current Plan</span>
                  <span className="font-bold text-slate-900">
                    {detailsModal.currentPlan || 'Free Trial'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Tenant ID</span>
                  <span className="font-mono text-[11px] text-slate-800">{detailsModal.tenantId}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Current Trial Expiry</span>
                  <span className="font-semibold text-slate-900">
                    {formatFullDate(detailsModal.currentTrialExpiry || detailsModal.previousExpiry)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Requested Days</span>
                  <span className="font-bold text-indigo-700">+{detailsModal.requestedDays} Days</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Request Date</span>
                  <span className="text-slate-800">{formatDateTime(detailsModal.requestedAt)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Request Status</span>
                  <span className="font-extrabold text-slate-900">{detailsModal.status}</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3">
                <span className="text-slate-500 block text-[10px] uppercase font-bold mb-1">
                  Tenant Justification / Reason
                </span>
                <p className="text-slate-800 leading-relaxed">{detailsModal.reason}</p>
              </div>

              {(detailsModal.reviewedAt || detailsModal.adminNotes) && (
                <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-3 space-y-1">
                  <span className="text-indigo-900 block text-[10px] uppercase font-bold">
                    SuperAdmin Review Decision
                  </span>
                  {detailsModal.approvedDays ? (
                    <p className="text-emerald-800 font-semibold">
                      Approved Days: +{detailsModal.approvedDays} days &bull; New Expiry: {formatFullDate(detailsModal.newExpiry)}
                    </p>
                  ) : null}
                  {detailsModal.adminNotes && (
                    <p className="text-slate-700">Notes: {detailsModal.adminNotes}</p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Reviewed by {detailsModal.reviewedBy || 'SuperAdmin'} on {formatDateTime(detailsModal.reviewedAt)}
                  </p>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailsModal(null)}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPROVE REQUEST MODAL WITH CALCULATED NEW EXPIRY PREVIEW */}
      {approveModal.open && approveModal.request && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-5">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <CheckCircle2 size={20} className="text-emerald-300" />
                Approve Free Trial Extension Request
              </h3>
              <p className="text-xs text-emerald-100 mt-0.5">
                {approveModal.request.tenantName || approveModal.request.tenant?.name} ({approveModal.request.tenantId})
              </p>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Approved Extension Days (Policy: {policyLimits.minDays}–{policyLimits.maxDays} days):
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[3, 7, 14, 15, 30].map((d) => (
                    <button
                      type="button"
                      key={d}
                      onClick={() =>
                        setApproveModal((prev) => ({ ...prev, approvedDays: String(d) }))
                      }
                      className={`px-3 py-1.5 font-bold rounded-lg border transition ${
                        parsedApproveDays === d
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                  <input
                    type="number"
                    min={policyLimits.minDays}
                    max={policyLimits.maxDays}
                    value={approveModal.approvedDays}
                    onChange={(e) =>
                      setApproveModal((prev) => ({ ...prev, approvedDays: e.target.value }))
                    }
                    className="w-24 p-1.5 border border-slate-300 rounded-lg text-center font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                {!isApproveDaysValid && (
                  <p className="text-rose-600 font-semibold mt-1">
                    Enter a positive whole number between {policyLimits.minDays} and {policyLimits.maxDays}.
                  </p>
                )}
              </div>

              {/* Explicit Current -> Approved -> New Expiry Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 pb-1 border-b border-slate-200">
                  <Calendar size={14} className="text-emerald-700" />
                  <span>Calculated Entitlement Expiry Preview</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current expiry:</span>
                  <span className="font-bold text-slate-900">
                    {formatFullDate(approveModal.request.currentTrialExpiry || approveModal.request.previousExpiry)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Approved extension:</span>
                  <span className="font-bold text-indigo-700">
                    {isApproveDaysValid ? `${parsedApproveDays} days` : '—'}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200">
                  <span className="text-slate-700 font-bold">New expiry:</span>
                  <span className="font-extrabold text-emerald-700">
                    {calculatedNewExpiry ? formatFullDate(calculatedNewExpiry) : '—'}
                  </span>
                </div>
              </div>

              {isApproveDaysValid && !willRestoreAccess && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 flex items-start gap-2">
                  <AlertTriangle size={16} className="shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    The calculated new expiry is still in the past. Increase approved days to restore active trial access immediately.
                  </span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Admin Note (Optional):
                </label>
                <textarea
                  rows={2}
                  value={approveModal.adminNotes}
                  onChange={(e) =>
                    setApproveModal((prev) => ({ ...prev, adminNotes: e.target.value }))
                  }
                  placeholder="Optional note recorded in audit trail and sent to tenant..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setApproveModal({
                      open: false,
                      request: null,
                      approvedDays: '7',
                      adminNotes: '',
                      submitting: false,
                    })
                  }
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-900 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={approveModal.submitting || !isApproveDaysValid}
                  onClick={handleConfirmApprove}
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {approveModal.submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Approving...</span>
                    </>
                  ) : (
                    <span>Confirm Approval</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REJECT REQUEST MODAL */}
      {rejectModal.open && rejectModal.request && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-gradient-to-r from-rose-800 to-red-900 text-white p-5">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <XCircle size={20} className="text-rose-300" />
                Reject Free Trial Extension Request
              </h3>
              <p className="text-xs text-rose-100 mt-0.5">
                {rejectModal.request.tenantName || rejectModal.request.tenant?.name} ({rejectModal.request.tenantId})
              </p>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Rejection Reason (Required):
                </label>
                <textarea
                  rows={3}
                  value={rejectModal.reason}
                  onChange={(e) =>
                    setRejectModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  placeholder="Provide a clear reason to notify the tenant operator..."
                  className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setRejectModal({ open: false, request: null, reason: '', submitting: false })
                  }
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-900 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={rejectModal.submitting}
                  onClick={handleConfirmReject}
                  className="px-5 py-2 font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  {rejectModal.submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Rejecting...</span>
                    </>
                  ) : (
                    <span>Confirm Rejection</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (hideContainerCard) {
    return content;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      {content}
    </div>
  );
};

export default TrialExtensionRequestsPanel;
