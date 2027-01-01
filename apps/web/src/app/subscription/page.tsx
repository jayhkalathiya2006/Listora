'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  ReceiptText,
  X,
} from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiBlobFetch, apiFetch, ApiError } from '@/lib/api-client';

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceAmount: string | number;
  currency: string;
  billingCycle: string;
  validityDays: number | null;
  isFreePlan: boolean;
  isPublic: boolean;
}

interface CurrentSubResponse {
  current: {
    id: string;
    status: string;
    startsAt: string;
    expiresAt: string | null;
    plan: PlanItem;
  } | null;
  history: Array<{
    id: string;
    status: string;
    startsAt: string;
    expiresAt: string | null;
    plan: PlanItem;
  }>;
}

interface PaymentRow {
  id: string;
  amount: string | number;
  currency: string;
  status: string;
  gateway: string;
  paidAt: string | null;
  subscription: { plan: { name: string } };
  invoice: { id: string; invoiceNumber: string } | null;
}

interface RefundRow {
  id: string;
  hoursElapsed: string | number;
  isWithin28hWindow: boolean;
  status: string;
  adminDecisionNote: string | null;
  subscription: { plan: { name: string } };
  ticket: { id: string; ticketNumber: string; status: string };
}

export default function SubscriptionPage() {
  const queryClient = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundSubId, setRefundSubId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data: subData } = useQuery({
    queryKey: ['subscription-current'],
    queryFn: () => apiFetch<CurrentSubResponse>('/subscriptions/current', { scope: 'user' }),
  });

  const { data: plans } = useQuery({
    queryKey: ['subscription-plans'],
    queryFn: () => apiFetch<PlanItem[]>('/subscriptions/plans', { scope: 'user' }),
  });

  const { data: payments } = useQuery({
    queryKey: ['subscription-payments'],
    queryFn: () => apiFetch<PaymentRow[]>('/subscriptions/payments', { scope: 'user' }),
  });

  const { data: refunds } = useQuery({
    queryKey: ['subscription-refunds'],
    queryFn: () => apiFetch<RefundRow[]>('/subscriptions/refund-requests', { scope: 'user' }),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planId: string) =>
      apiFetch('/subscriptions/checkout', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({ planId }),
      }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Plan activated and PDF invoice generated!' });
      queryClient.invalidateQueries({ queryKey: ['subscription-current'] });
      queryClient.invalidateQueries({ queryKey: ['subscription-payments'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Checkout failed' }),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/subscriptions/cancel', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({ reason: cancelReason }),
      }),
    onSuccess: (res) => {
      setCancelOpen(false);
      setCancelReason('');
      setFeedback({ type: 'ok', text: res.message });
      queryClient.invalidateQueries({ queryKey: ['subscription-current'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Cancel failed' }),
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      apiFetch('/subscriptions/refund-requests', {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({ subscriptionId: refundSubId, reason: refundReason }),
      }),
    onSuccess: () => {
      setRefundSubId(null);
      setRefundReason('');
      setFeedback({
        type: 'ok',
        text: 'Refund request submitted through the Support System. You can track replies in Support Center.',
      });
      queryClient.invalidateQueries({ queryKey: ['subscription-refunds'] });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['shell-notifications'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Refund request failed' }),
  });

  async function downloadInvoice(invoiceId: string, invoiceNumber: string) {
    try {
      const blob = await apiBlobFetch(`/subscriptions/invoices/${invoiceId}/download`, 'user');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceNumber}.pdf`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to download PDF invoice.',
      });
    }
  }

  const current = subData?.current;

  return (
    <UserShell
      title="Pricing & Subscription"
      subtitle="View your active plan, upgrade or cancel, download PDF invoices, and submit 28-hour refund requests."
    >
      <div className="space-y-6">
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Current Plan Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Subscription</p>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-slate-900">
                {current ? current.plan.name : 'No Active Plan'}
              </h2>
              {current && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    current.status === 'ACTIVE'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {current.status}
                </span>
              )}
            </div>
            {current && (
              <p className="text-xs text-slate-500">
                Started: {new Date(current.startsAt).toLocaleDateString()} • Expiry:{' '}
                {current.expiresAt ? new Date(current.expiresAt).toLocaleDateString() : 'No fixed expiry'}
              </p>
            )}
          </div>

          {current && current.status === 'ACTIVE' && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setRefundSubId(current.id)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Request Refund (28h Policy)
              </button>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Cancel Plan
              </button>
            </div>
          )}
        </div>

        {/* Available Plans */}
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Available Plans</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(plans || []).map((plan) => {
              const isCurrent = current?.status === 'ACTIVE' && current.plan.id === plan.id;
              return (
                <div key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-blue-600">{plan.billingCycle}</span>
                      {!plan.isPublic && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          Preview Tier
                        </span>
                      )}
                    </div>
                    <h4 className="mt-2 text-lg font-bold text-slate-900">{plan.name}</h4>
                    <p className="mt-1 text-2xl font-extrabold text-slate-900">
                      {plan.currency} {Number(plan.priceAmount).toFixed(2)}
                    </p>
                    <p className="mt-2 text-xs text-slate-600">{plan.description}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      Validity: {plan.validityDays ? `${plan.validityDays} days` : 'Perpetual'} • Seller Accounts:
                      Unlimited initially
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || checkoutMutation.isPending}
                    onClick={() => checkoutMutation.mutate(plan.id)}
                    className="w-full rounded-xl py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: isCurrent ? '#64748B' : 'var(--brand-primary)' }}
                  >
                    {isCurrent ? 'Current Plan' : Number(plan.priceAmount) === 0 ? 'Switch to Free Plan' : 'Activate / Upgrade'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment History & Invoices */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900">Payment History & Invoices</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!payments?.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">No payments recorded yet.</td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.subscription.plan.name}</td>
                      <td className="px-4 py-3">{p.currency} {Number(p.amount).toFixed(2)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{p.gateway}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {p.paidAt ? new Date(p.paidAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.invoice ? (
                          <button
                            type="button"
                            onClick={() => downloadInvoice(p.invoice!.id, p.invoice!.invoiceNumber)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" /> {p.invoice.invoiceNumber}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Refund Requests */}
        {Boolean(refunds?.length) && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ReceiptText className="h-4 w-4 text-blue-600" /> My Refund Requests
            </h3>
            <div className="divide-y divide-slate-100">
              {refunds!.map((r) => (
                <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {r.subscription.plan.name} • Ticket #{r.ticket.ticketNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      Elapsed: {Number(r.hoursElapsed).toFixed(1)}h (
                      {r.isWithin28hWindow ? 'Within 28h window' : 'Past 28h window'})
                      {r.adminDecisionNote ? ` • Note: ${r.adminDecisionNote}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {r.status}
                    </span>
                    <Link href={`/support`} className="text-xs font-semibold text-blue-600 hover:underline">
                      Open Ticket
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cancel Plan Modal */}
      {cancelOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Cancel Current Plan</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason('');
                }}
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Cancellation does not automatically issue a refund. If eligible within 28 hours of purchase, submit a
                refund request through Support after or before cancelling.
              </span>
            </div>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelOpen(false);
                  setCancelReason('');
                }}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                Keep Plan
              </button>
              <button
                type="button"
                disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Request Modal */}
      {refundSubId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Submit Refund Request via Support</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setRefundSubId(null);
                  setRefundReason('');
                }}
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Requests submitted within 28 hours of purchase are eligible for refund review by the Super Admin. A Support
              Ticket will be created automatically for communication.
            </p>
            <textarea
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Describe why you are requesting a refund..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRefundSubId(null);
                  setRefundReason('');
                }}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                disabled={refundReason.trim().length < 5 || refundMutation.isPending}
                onClick={() => refundMutation.mutate()}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                Submit Refund Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </UserShell>
  );
}
