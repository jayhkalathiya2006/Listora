'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Gift, Plus, RefreshCw, X } from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface PlanRow {
  id: string;
  code: string;
  name: string;
  priceAmount: string | number;
  currency: string;
  billingCycle: string;
  validityDays: number | null;
  isFreePlan: boolean;
  isPublic: boolean;
  isActive: boolean;
  _count: { subscriptions: number };
}

interface SubRow {
  id: string;
  status: string;
  startsAt: string;
  expiresAt: string | null;
  user: { id: string; fullName: string; email: string; status: string };
  plan: { name: string; code: string; isFreePlan: boolean };
}

interface SimpleUser {
  id: string;
  fullName: string;
  email: string;
}

export default function AdminPlansPage() {
  const queryClient = useQueryClient();
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [validityDays, setValidityDays] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('499');
  const [newDays, setNewDays] = useState('30');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { data: plans } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: () => apiFetch<PlanRow[]>('/admin/plans', { scope: 'admin' }),
  });

  const { data: subscriptions } = useQuery({
    queryKey: ['admin-subscriptions'],
    queryFn: () => apiFetch<SubRow[]>('/admin/plans/subscriptions', { scope: 'admin' }),
  });

  const { data: usersRes } = useQuery({
    queryKey: ['admin-users-for-plan'],
    queryFn: () => apiFetch<{ items: SimpleUser[] }>('/admin/users?limit=100', { scope: 'admin' }),
  });

  const assignFreeMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/plans/assign-free', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({
          userId: selectedUserId,
          validityDays: validityDays ? Number(validityDays) : null,
        }),
      }),
    onSuccess: () => {
      setAssignModalOpen(false);
      setSelectedUserId('');
      setValidityDays('');
      setMsg({ type: 'ok', text: 'Free Plan assigned to user.' });
      queryClient.invalidateQueries({ queryKey: ['admin-subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setMsg({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to assign Free Plan' }),
  });

  const createPlanMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/plans', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          name: newName.trim(),
          priceAmount: Number(newPrice),
          billingCycle: 'MONTHLY',
          validityDays: newDays ? Number(newDays) : null,
          isPublic: true,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setNewCode('');
      setNewName('');
      setMsg({ type: 'ok', text: 'Pricing plan created.' });
      queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
    },
    onError: (err) => setMsg({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to create pricing plan' }),
  });

  const sweepExpiryMutation = useMutation({
    mutationFn: () => apiFetch<{ expiredCount: number }>('/admin/plans/expire-sweep', { method: 'POST', scope: 'admin' }),
    onSuccess: (res) => {
      setMsg({ type: 'ok', text: `Expiry check complete: ${res.expiredCount} overdue subscription(s) expired.` });
      queryClient.invalidateQueries({ queryKey: ['admin-subscriptions'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setMsg({ type: 'err', text: err instanceof ApiError ? err.message : 'Expiry sweep failed' }),
  });

  return (
    <AdminShell
      title="Pricing Plan Management"
      subtitle="Manage pricing plans, assign Free Plans to sellers, and inspect user plan expiries."
    >
      <div className="space-y-6">
        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
              msg.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span>{msg.text}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setAssignModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Gift className="h-4 w-4" /> Assign Free Plan to User
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Create Plan
          </button>
          <button
            type="button"
            onClick={() => sweepExpiryMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" /> Run Expiry Check Now
          </button>
        </div>

        {/* Plans List */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(plans || []).map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-amber-400">{p.code}</span>
                <span className="text-slate-400">{p._count.subscriptions} subscription(s)</span>
              </div>
              <h3 className="text-lg font-bold text-white">{p.name}</h3>
              <p className="text-xl font-extrabold text-slate-100">
                {p.currency} {Number(p.priceAmount).toFixed(2)}
              </p>
              <p className="text-xs text-slate-400">
                Cycle: {p.billingCycle} • Validity: {p.validityDays ? `${p.validityDays} days` : 'Perpetual'}
              </p>
            </div>
          ))}
        </div>

        {/* Assigned User Subscriptions */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-4">
            <h2 className="text-base font-bold text-white">User Plan Assignments & Validity</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Start Date</th>
                  <th className="px-4 py-3">Expiry Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {!subscriptions?.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No user subscriptions yet.</td>
                  </tr>
                ) : (
                  subscriptions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{sub.user.fullName}</p>
                        <p className="text-xs text-slate-400">{sub.user.email}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-200">{sub.plan.name}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            sub.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {new Date(sub.startsAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {sub.expiresAt ? new Date(sub.expiresAt).toLocaleDateString() : 'No expiry'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Assign Free Plan Modal */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Assign Free Plan to Seller</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setAssignModalOpen(false);
                  setSelectedUserId('');
                  setValidityDays('');
                }}
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Select User</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">-- Choose Registered User --</option>
                {(usersRes?.items || []).map((u) => (
                  <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Optional Validity Days (leave blank for perpetual)</label>
              <input
                type="number"
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                placeholder="e.g. 30"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300">
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedUserId || assignFreeMutation.isPending}
                onClick={() => assignFreeMutation.mutate()}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Assign Free Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Plan Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create Pricing Plan</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setCreateOpen(false);
                  setNewCode('');
                  setNewName('');
                }}
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <input placeholder="Plan Code (e.g. STARTER)" value={newCode} onChange={(e) => setNewCode(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            <input placeholder="Plan Name" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min="0" placeholder="Price (INR)" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
              <input type="number" min="1" placeholder="Validity Days" value={newDays} onChange={(e) => setNewDays(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  setNewCode('');
                  setNewName('');
                }}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={newCode.trim().length < 2 || newName.trim().length < 2 || createPlanMutation.isPending}
                onClick={() => createPlanMutation.mutate()}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
              >
                {createPlanMutation.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
