'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, ShieldAlert, ShieldCheck, Store } from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface UserDetailResponse {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  suspensionReason: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  sellerAccounts: Array<{
    id: string;
    accountLabel: string;
    externalSellerId: string;
    connectionStatus: string;
    marketplace: { code: string; displayName: string };
  }>;
  subscriptions: Array<{
    id: string;
    status: string;
    startsAt: string;
    expiresAt: string | null;
    plan: { name: string; code: string };
  }>;
  statusLogs: Array<{
    id: string;
    previousStatus: string;
    newStatus: string;
    reason: string;
    createdAt: string;
    admin: { fullName: string; email: string };
  }>;
}

export default function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const [reasonInput, setReasonInput] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-user-detail', id],
    queryFn: () => apiFetch<UserDetailResponse>(`/admin/users/${id}`, { scope: 'admin' }),
  });

  const suspendMutation = useMutation({
    mutationFn: (reason: string) =>
      apiFetch(`/admin/users/${id}/suspend`, {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setActionError(null);
      setReasonInput('');
      queryClient.invalidateQueries({ queryKey: ['admin-user-detail', id] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to suspend user.'),
  });

  const activateMutation = useMutation({
    mutationFn: (reason: string) =>
      apiFetch(`/admin/users/${id}/activate`, {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setActionError(null);
      setReasonInput('');
      queryClient.invalidateQueries({ queryKey: ['admin-user-detail', id] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to reactivate user.'),
  });

  return (
    <AdminShell
      title="User Profile (Read-Only)"
      subtitle="View user metadata, connected seller accounts, and suspension/reactivation history."
    >
      <div className="space-y-6">
        <Link href="/admin/users" className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Users Directory
        </Link>

        {actionError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {actionError}
          </div>
        )}

        {isLoading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
            Loading read-only user details...
          </div>
        ) : isError || !data ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center text-sm text-red-300">
            {error instanceof Error ? error.message : 'Unable to load user profile.'}
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-white">{data.fullName}</h2>
                  <p className="text-sm text-slate-400">{data.email}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    data.status === 'ACTIVE'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {data.status}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">User ID</p>
                  <p className="font-mono text-xs text-slate-200 mt-1 break-all">{data.id}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Registration Date</p>
                  <p className="text-slate-200 mt-1">{new Date(data.createdAt).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Last Login</p>
                  <p className="text-slate-200 mt-1">
                    {data.lastLoginAt ? new Date(data.lastLoginAt).toLocaleString() : 'Never'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Password Access</p>
                  <p className="text-amber-300 mt-1 flex items-center gap-1 text-xs">
                    <Lock className="h-3.5 w-3.5" /> Protected (Never Readable/Editable)
                  </p>
                </div>
              </div>

              {data.suspensionReason && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-200">
                  Current Suspension Reason: {data.suspensionReason}
                </div>
              )}

              {/* Suspend / Reactivate Control */}
              <div className="border-t border-slate-800 pt-4 flex flex-col sm:flex-row gap-3">
                <input
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder={
                    data.status === 'ACTIVE'
                      ? 'Enter suspension reason (required to suspend)...'
                      : 'Optional reactivation note...'
                  }
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
                {data.status === 'ACTIVE' ? (
                  <button
                    type="button"
                    disabled={reasonInput.trim().length < 3 || suspendMutation.isPending}
                    onClick={() => suspendMutation.mutate(reasonInput)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    <ShieldAlert className="h-4 w-4" /> Suspend Account
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(reasonInput || 'Reactivated by Super Admin')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" /> Reactivate Account
                  </button>
                )}
              </div>
            </div>

            {/* Connected Seller Accounts (Metadata Only) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Store className="h-4 w-4 text-amber-400" /> Connected Seller Accounts ({data.sellerAccounts.length})
              </h3>
              {data.sellerAccounts.length === 0 ? (
                <p className="text-sm text-slate-400">No marketplace accounts connected.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.sellerAccounts.map((sa) => (
                    <div key={sa.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-white">{sa.accountLabel}</p>
                        <p className="text-xs text-slate-400">
                          {sa.marketplace.displayName} • Seller ID: {sa.externalSellerId}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-200">
                        {sa.connectionStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Suspension / Reactivation History */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-3">
              <h3 className="text-base font-bold text-white">Suspension & Reactivation History</h3>
              {data.statusLogs.length === 0 ? (
                <p className="text-sm text-slate-400">No status changes recorded.</p>
              ) : (
                <div className="divide-y divide-slate-800">
                  {data.statusLogs.map((log) => (
                    <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-semibold text-slate-200">
                          {log.previousStatus} → {log.newStatus}
                        </p>
                        <p className="text-xs text-slate-400">
                          Reason: {log.reason} • By {log.admin.fullName}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
