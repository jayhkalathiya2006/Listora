'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', unreadOnly],
    queryFn: () =>
      apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
        `/notifications?unreadOnly=${unreadOnly}`,
        { scope: 'user' },
      ),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH', scope: 'user' }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['shell-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to mark notification as read.'),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST', scope: 'user' }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['shell-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to mark all notifications as read.'),
  });

  return (
    <UserShell
      title="Notification Center"
      subtitle="Listing outcomes, account reauthorization alerts, plan reminders, payment confirmations, and support replies."
      unreadNotifications={data?.unreadCount}
    >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                !unreadOnly ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                unreadOnly ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              Unread ({data?.unreadCount ?? 0})
            </button>
          </div>

          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm divide-y divide-slate-100">
          {isLoading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading notifications...</p>
          ) : !data?.items.length ? (
            <p className="p-10 text-center text-sm text-slate-500">No notifications right now.</p>
          ) : (
            data.items.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !n.isRead ? 'bg-blue-50/40' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell className={`h-4 w-4 mt-1 shrink-0 ${!n.isRead ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {n.type}
                      </span>
                      <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{n.body}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.actionUrl && (
                    <Link href={n.actionUrl} className="text-xs font-semibold text-blue-600 hover:underline">
                      Open
                    </Link>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markReadMutation.mutate(n.id)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </UserShell>
  );
}
