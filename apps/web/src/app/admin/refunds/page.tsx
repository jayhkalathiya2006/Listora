'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, X } from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface AdminRefundItem {
  id: string;
  reason: string;
  hoursElapsed: string | number;
  isWithin28hWindow: boolean;
  status: string;
  adminDecisionNote: string | null;
  requestedAt: string;
  user: { id: string; fullName: string; email: string };
  subscription: { plan: { name: string } };
  payment: { amount: string | number; currency: string } | null;
  ticket: { id: string; ticketNumber: string; status: string };
}

export default function AdminRefundsPage() {
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState<AdminRefundItem | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<'APPROVED' | 'REJECTED' | 'PROCESSED'>('APPROVED');
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-refunds'],
    queryFn: () => apiFetch<AdminRefundItem[]>('/admin/refunds', { scope: 'admin' }),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/refunds/${reviewing!.id}/review`, {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ status: decisionStatus, adminDecisionNote: note }),
      }),
    onSuccess: () => {
      setActionError(null);
      setReviewing(null);
      setNote('');
      queryClient.invalidateQueries({ queryKey: ['admin-refunds'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to save refund decision.'),
  });

  return (
    <AdminShell
      title="Refund Requests (28-Hour Policy)"
      subtitle="Review user refund requests submitted via Support, inspect 28-hour eligibility, and record decisions."
    >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {actionError}
          </div>
        )}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">User & Plan</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">28h Eligibility</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ticket</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading refund requests...</td>
              </tr>
            ) : !data?.length ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">No refund requests submitted yet.</td>
              </tr>
            ) : (
              data.map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-white">{r.user.fullName}</p>
                    <p className="text-xs text-slate-400">
                      {r.user.email} • {r.subscription.plan.name}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-slate-200">
                    {r.payment ? `${r.payment.currency} ${Number(r.payment.amount).toFixed(2)}` : 'Free / N/A'}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        r.isWithin28hWindow
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-red-500/15 text-red-300'
                      }`}
                    >
                      <Clock className="h-3 w-3" /> {Number(r.hoursElapsed).toFixed(1)}h (
                      {r.isWithin28hWindow ? 'Eligible <=28h' : 'Ineligible >28h'})
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <Link href="/admin/tickets" className="text-xs text-amber-400 hover:underline">
                      #{r.ticket.ticketNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewing(r);
                        setDecisionStatus(r.isWithin28hWindow ? 'APPROVED' : 'REJECTED');
                        setNote(
                          r.isWithin28hWindow
                            ? 'Submitted within 28-hour eligibility window. Approved.'
                            : 'Request submitted after the 28-hour refund eligibility window.',
                        );
                      }}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      </div>

      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Review Refund Request</h3>
              <button type="button" aria-label="Close" onClick={() => setReviewing(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <p className="text-xs text-slate-300">
              Reason: <span className="text-white">{reviewing.reason}</span>
            </p>
            <select
              value={decisionStatus}
              onChange={(e) => setDecisionStatus(e.target.value as 'APPROVED' | 'REJECTED' | 'PROCESSED')}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="APPROVED">APPROVED</option>
              <option value="PROCESSED">PROCESSED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Admin decision note (also posted to Support ticket thread)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewing(null)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300">
                Cancel
              </button>
              <button
                type="button"
                disabled={note.trim().length < 3 || reviewMutation.isPending}
                onClick={() => reviewMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                <CheckCircle2 className="h-4 w-4" /> Save Decision
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
