'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Search, ShieldAlert, ShieldCheck, Lock, X } from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  suspensionReason: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  connectedSellerAccountsCount: number;
  currentSubscription: {
    status: string;
    plan: { name: string };
  } | null;
}

interface UsersResponse {
  items: AdminUserRow[];
  pagination: { page: number; total: number; totalPages: number };
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRow | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-users', search, status, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      return apiFetch<UsersResponse>(`/admin/users?${params.toString()}`, { scope: 'admin' });
    },
  });

  const suspendMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiFetch(`/admin/users/${id}/suspend`, {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      setActionError(null);
      setSuspendTarget(null);
      setSuspendReason('');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to suspend user.'),
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/users/${id}/activate`, {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({ reason: 'Reactivated from Super Admin Users directory' }),
      }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to activate user.'),
  });

  return (
    <AdminShell
      title="User Management (Read-Only)"
      subtitle="Inspect registered seller accounts and manage Suspend / Activate status. Profile editing and password viewing are disabled."
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
          <Lock className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Privacy & RBAC Enforcement: Super Admin access to user details is strictly read-only. Passwords are
            Argon2id-hashed and never readable or editable.
          </span>
        </div>

        {actionError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {actionError}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by user name or email..."
              className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3.5">User</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Seller Accounts</th>
                <th className="px-4 py-3.5">Current Plan</th>
                <th className="px-4 py-3.5">Last Login</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Loading users...
                  </td>
                </tr>
              ) : !data?.items.length ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                data.items.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white">{u.fullName}</p>
                      <p className="text-xs text-slate-400">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : u.status === 'SUSPENDED'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">{u.connectedSellerAccountsCount}</td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {u.currentSubscription ? u.currentSubscription.plan.name : 'None'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-400">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <Link
                        href={`/admin/users/${u.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Link>
                      {u.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => setSuspendTarget(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => activateMutation.mutate(u.id)}
                          disabled={activateMutation.isPending}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} users)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-800 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-800 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Suspend Reason Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Suspend User Account</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setSuspendTarget(null);
                  setSuspendReason('');
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300">
              Suspending <span className="font-semibold text-white">{suspendTarget.email}</span> immediately revokes
              active sessions and blocks login.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Suspension Reason (Required)</label>
              <textarea
                rows={3}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Enter reason shown in audit log and suspension notice..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSuspendTarget(null);
                  setSuspendReason('');
                }}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspendReason.trim().length < 3 || suspendMutation.isPending}
                onClick={() => suspendMutation.mutate({ id: suspendTarget.id, reason: suspendReason })}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {suspendMutation.isPending ? 'Suspending...' : 'Confirm Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
