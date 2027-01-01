'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Download, HeadphonesIcon, Paperclip, Plus, Send, X } from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiBlobFetch, apiFetch, ApiError } from '@/lib/api-client';
import { createScopedSocket } from '@/lib/socket';

interface TicketSummary {
  id: string;
  ticketNumber: string;
  category: string;
  subject: string;
  priority: string;
  status: string;
  lastMessageAt: string;
  _count: { messages: number };
}

interface TicketAttachment {
  id: string;
  originalFilename: string;
  sizeBytes: number;
}

interface TicketMessage {
  id: string;
  senderType: 'USER' | 'SUPER_ADMIN';
  messageBody: string;
  createdAt: string;
  attachments: TicketAttachment[];
}

interface TicketDetail extends TicketSummary {
  description: string;
  messages: TicketMessage[];
}

export default function UserSupportPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [category, setCategory] = useState('GENERAL');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [newFiles, setNewFiles] = useState<File[]>([]);

  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { data: tickets } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => apiFetch<TicketSummary[]>('/support/tickets', { scope: 'user' }),
  });

  const activeTicketId = selectedId || tickets?.[0]?.id || null;

  const { data: detail } = useQuery({
    queryKey: ['my-ticket-detail', activeTicketId],
    enabled: Boolean(activeTicketId),
    queryFn: () => apiFetch<TicketDetail>(`/support/tickets/${activeTicketId}`, { scope: 'user' }),
  });

  useEffect(() => {
    if (!activeTicketId) return;
    const socket = createScopedSocket('user');
    socket.emit('ticket:join', { ticketId: activeTicketId });
    socket.on('ticket:message', (evt: { ticketId: string }) => {
      if (evt.ticketId === activeTicketId) {
        queryClient.invalidateQueries({ queryKey: ['my-ticket-detail', activeTicketId] });
        queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [activeTicketId, queryClient]);

  const createMutation = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('category', category);
      form.append('subject', subject);
      form.append('description', description);
      newFiles.forEach((f) => form.append('attachments', f));
      return apiFetch<TicketDetail>('/support/tickets', {
        method: 'POST',
        scope: 'user',
        body: form,
      });
    },
    onSuccess: (created) => {
      setError(null);
      setCreateOpen(false);
      setSubject('');
      setDescription('');
      setNewFiles([]);
      setSelectedId(created.id);
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Unable to submit support ticket.'),
  });

  const replyMutation = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('messageBody', replyText);
      replyFiles.forEach((f) => form.append('attachments', f));
      return apiFetch(`/support/tickets/${activeTicketId}/messages`, {
        method: 'POST',
        scope: 'user',
        body: form,
      });
    },
    onSuccess: () => {
      setError(null);
      setReplyText('');
      setReplyFiles([]);
      queryClient.invalidateQueries({ queryKey: ['my-ticket-detail', activeTicketId] });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Unable to send reply.'),
  });

  async function downloadAttachment(attId: string, filename: string) {
    try {
      const blob = await apiBlobFetch(`/support/attachments/${attId}`, 'user');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to download attachment.');
    }
  }

  return (
    <UserShell
      title="Support Center"
      subtitle="Create support tickets, attach screenshots/documents, and chat directly with the Super Admin team."
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: My Tickets */}
        <div className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <HeadphonesIcon className="h-4 w-4 text-blue-600" /> My Tickets ({tickets?.length ?? 0})
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="h-3.5 w-3.5" /> New Ticket
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-140 overflow-y-auto">
            {!tickets?.length ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No tickets yet. Click &ldquo;New Ticket&rdquo; if you need help.
              </p>
            ) : (
              tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors ${
                    activeTicketId === t.id ? 'bg-(--cb-primary-soft) border-l-4 border-blue-600' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-slate-500">{t.ticketNumber}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                      {t.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 truncate">{t.subject}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.category} • {t._count.messages} message(s)
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Ticket Thread */}
        <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col min-h-130">
          {!detail ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
              Select a ticket or create a new support request.
            </div>
          ) : (
            <>
              <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {detail.ticketNumber} • {detail.category} • Priority: {detail.priority}
                  </p>
                  <h3 className="text-base font-bold text-slate-900">{detail.subject}</h3>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  {detail.status}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-105 bg-slate-50/50">
                {detail.messages.map((m) => {
                  const isUser = m.senderType === 'USER';
                  return (
                    <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                          isUser
                            ? 'bg-blue-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        <p className="text-[11px] font-semibold opacity-75 mb-1">
                          {isUser ? 'You' : 'Super Admin Support'} •{' '}
                          {new Date(m.createdAt).toLocaleString()}
                        </p>
                        <p className="whitespace-pre-wrap">{m.messageBody}</p>
                        {m.attachments.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-white/20 space-y-1">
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

              {detail.status !== 'CLOSED' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (replyText.trim()) replyMutation.mutate();
                  }}
                  className="border-t border-slate-200 p-4 space-y-2"
                >
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a reply to Super Admin..."
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                    <label className="cursor-pointer rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1">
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
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </div>
                  {replyFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {replyFiles.map((f, idx) => (
                        <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px]">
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
              )}
            </>
          )}
        </div>
      </div>
      </div>

      {/* Create Ticket Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create Support Ticket</h3>
              <button type="button" aria-label="Close" onClick={() => setCreateOpen(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="GENERAL">General Issue</option>
                <option value="LISTING">Product / Listing Issue</option>
                <option value="ACCOUNT">Seller Account Connection</option>
                <option value="BILLING">Subscription & Billing</option>
                <option value="REFUND">Refund Inquiry</option>
              </select>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ticket Subject"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detailed description of the issue..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <label className="block text-xs text-slate-600">
                Attach screenshots or documents (PNG, JPG, PDF, XLSX, CSV — max 5 files):
                <input
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,.xlsx"
                  className="mt-1.5 block w-full text-xs"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    e.target.value = '';
                    setNewFiles((prev) => [...prev, ...picked].slice(0, 5));
                  }}
                />
              </label>
              {newFiles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {newFiles.map((f, idx) => (
                    <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px]">
                      {f.name}
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={subject.trim().length < 3 || description.trim().length < 5 || createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UserShell>
  );
}
