'use client';

import { useQuery } from '@tanstack/react-query';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch } from '@/lib/api-client';

interface AuditRow {
  id: string;
  actorType: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => apiFetch<AuditRow[]>('/admin/audit-logs?limit=100', { scope: 'admin' }),
  });

  return (
    <AdminShell title="Platform Audit Logs" subtitle="Security and sensitive administrative action records.">
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Resource</th>
              <th className="px-4 py-3">IP Address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading audit logs...</td>
              </tr>
            ) : !data?.length ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No audit records yet.</td>
              </tr>
            ) : (
              data.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-amber-300">{log.actorType}</td>
                  <td className="px-4 py-3 font-medium text-white">{log.action}</td>
                  <td className="px-4 py-3 text-slate-300">{log.resourceType}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{log.ipAddress || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
