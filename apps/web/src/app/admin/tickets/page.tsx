'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, HeadphonesIcon, Paperclip, Send, X } from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiBlobFetch, apiFetch, ApiError } from '@/lib/api-client';
import { createScopedSocket } from '@/lib/socket';

interface AdminTicketSummary {
  id: string;
  ticketNumber: string;
  category: string;
  subject: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  lastMessageAt: string;
  user: { fullName: string; email: string };
  _count: { messages: number };
}

interface AdminTicketDetail extends AdminTicketSummary {
  description: string;
  messages: Array<{
    id: string;
    senderType: 'USER' | 'SUPER_ADMIN';
    messageBody: string;
    createdAt: string;
    attachments: Array<{ id: string; originalFilename: string }>;
  }>;
}

export default function AdminTicketsPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: tickets } = useQuery({
    queryKey: ['admin-tickets', statusFilter, priorityFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (statusFilter) p.set('status', statusFilter);
      if (priorityFilter) p.set('priority', priorityFilter);
      return apiFetch<AdminTicketSummary[]>(`/admin/tickets?${p.toString()}`, { scope: 'admin' });
    },
  });

  const activeId = selectedId || tickets?.[0]?.id || null;

  const { data: detail } = useQuery({
    queryKey: ['admin-ticket-detail', activeId],
    enabled: Boolean(activeId),
    queryFn: () => apiFetch<AdminTicketDetail>(`/admin/tickets/${activeId}`, { scope: 'admin' }),
  });

  useEffect(() => {
    if (!activeId) return;
    const socket = createScopedSocket('admin');
    socket.emit('ticket:join', { ticketId: activeId });
    socket.on('ticket:message', () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ticket-detail', activeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [activeId, queryClient]);

  const updateMetaMutation = useMutation({
    mutationFn: (payload: { priority?: string; status?: string }) =>
      apiFetch(`/admin/tickets/${activeId}`, {
        method: 'PATCH',
        scope: 'admin',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-ticket-detail', activeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to update ticket metadata.'),
  });

  const replyMutation = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('messageBody', replyText);
      replyFiles.forEach((f) => form.append('attachments', f));
      return apiFetch(`/admin/tickets/${activeId}/messages`, {
        method: 'POST',
        scope: 'admin',
        body: form,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setReplyText('');
      setReplyFiles([]);
      queryClient.invalidateQueries({ queryKey: ['admin-ticket-detail', activeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to send admin reply.'),
  });

  async function downloadAttachment(attId: string, filename: string) {
    try {
      const blob = await apiBlobFetch(`/admin/tickets/attachments/${attId}`, 'admin');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to download attachment.');
    }
  }

  return (
    <AdminShell
      title="Support Management"
      subtitle="Respond to seller tickets, inspect attachments, and manage ticket priority & status."
    >
      <div className="space-y-4">
        {actionError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {actionError}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-slate-200"
          >
            <option value="">All Priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-800 px-4 py-3.5 text-sm font-bold text-white flex items-center gap-2">
              <HeadphonesIcon className="h-4 w-4 text-amber-400" /> User Tickets ({tickets?.length ?? 0})
            </div>
            <div className="divide-y divide-slate-800 max-h-135 overflow-y-auto">
              {!tickets?.length ? (
                <p className="p-6 text-center text-xs text-slate-400">No tickets match filters.</p>
              ) : (
                tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left px-4 py-3.5 hover:bg-slate-800/60 ${
                      activeId === t.id ? 'bg-slate-800 border-l-4 border-amber-400' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-amber-400">{t.ticketNumber}</span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-200">{t.status}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-white truncate">{t.subject}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {t.user.fullName} • {t.priority}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-800 bg-slate-900 flex flex-col min-h-130">
            {!detail ? (
              <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-400">
                Select a ticket to view conversation history.
              </div>
            ) : (
              <>
                <div className="border-b border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 max-w-full">
                    <p className="text-xs text-slate-400 wrap-break-word">
                      {detail.ticketNumber} • {detail.user.fullName} ({detail.user.email})
                    </p>
                    <h3 className="text-base font-bold text-white wrap-break-word">{detail.subject}</h3>
                  </div>

                  <div className="flex gap-2">
                    <select
                      value={detail.priority}
                      onChange={(e) => updateMetaMutation.mutate({ priority: e.target.value })}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="LOW">Low Priority</option>
                      <option value="MEDIUM">Medium Priority</option>
                      <option value="HIGH">High Priority</option>
                    </select>
                    <select
                      value={detail.status}
                      onChange={(e) => updateMetaMutation.mutate({ status: e.target.value })}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-105">
                  {detail.messages.map((m) => {
                    const isAdmin = m.senderType === 'SUPER_ADMIN';
                    return (
                      <div key={m.id} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                            isAdmin
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-100 border border-slate-700'
                          }`}
                        >
                          <p className="text-[11px] font-semibold opacity-75 mb-1">
                            {isAdmin ? 'Super Admin' : detail.user.fullName} •{' '}
                            {new Date(m.createdAt).toLocaleString()}
                          </p>
                          <p className="whitespace-pre-wrap">{m.messageBody}</p>
                          {m.attachments.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-black/15 space-y-1">
                              {m.attachments.map((att) => (
                                <button
                                  key={att.id}
                                  type="button"
                                  onClick={() => downloadAttachment(att.id, att.originalFilename)}
                                  className="flex items-center gap-1.5 text-xs underline"
                                >
                                  <Download className="h-3 w-3" /> {att.originalFilename}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (replyText.trim()) replyMutation.mutate();
                  }}
                  className="border-t border-slate-800 p-4 space-y-2"
                >
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply to seller..."
                      className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                    />
                    <label className="cursor-pointer rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 flex items-center gap-1">
                      <Paperclip className="h-4 w-4" />
                      {replyFiles.length > 0 ? `${replyFiles.length}` : ''}
                      <input
                        type="file"
                        multiple
                        accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.xlsx"
                        className="hidden"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files || []);
                          e.target.value = '';
                          setReplyFiles((prev) => [...prev, ...picked].slice(0, 5));
                        }}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={!replyText.trim() || replyMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" /> Reply
                    </button>
                  </div>
                  {replyFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {replyFiles.map((f, idx) => (
                        <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-200">
                          {f.name}
                          <button
                            type="button"
                            aria-label={`Remove ${f.name}`}
                            onClick={() => setReplyFiles((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
