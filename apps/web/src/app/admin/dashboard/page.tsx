'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AdminShell } from '@/components/layouts/admin-shell';
import { apiFetch } from '@/lib/api-client';
import {
  CorbelCount,
  CorbelDonut,
  CorbelEqualiser,
  CorbelGauge,
  CorbelInfoDot,
  CorbelLand,
  CorbelLensBarChart,
  CorbelMiniBars,
  CorbelMiniRing,
  CorbelSpark,
  formatNum,
  type BarDatum,
} from '@/components/ui/corbel-ui';

interface AdminDashboardData {
  users: { total: number; active: number; suspended: number; inactive: number };
  plans: { active: number; expired: number };
  tickets: { open: number; inProgress: number };
  refunds: { pending: number; approved: number; rejected: number; processed: number };
  recentPlatformActivity: Array<{
    id: string;
    actorType: string;
    actorId: string | null;
    action: string;
    resourceType: string;
    createdAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<AdminDashboardData>('/admin/dashboard', { scope: 'admin' }),
  });

  const openQueue = (data?.tickets.open ?? 0) + (data?.tickets.inProgress ?? 0);
  const activeRatio =
    (data?.users.total ?? 0) > 0 ? (data?.users.active ?? 0) / (data?.users.total ?? 1) : 1;

  const governanceHealth = useMemo(() => {
    if (!data) return 0;
    const backlogPenalty = Math.min(40, openQueue * 4 + data.refunds.pending * 5);
    const suspendPenalty = Math.min(20, data.users.suspended * 3);
    return Math.max(0, 100 - backlogPenalty - suspendPenalty);
  }, [data, openQueue]);

  const queueBars: BarDatum[] = [
    {
      key: 'users',
      label: 'Users',
      value: data?.users.total ?? 0,
      secondaryLabel: 'Active',
      secondaryValue: data?.users.active ?? 0,
      note: 'Read-only',
    },
    {
      key: 'plans',
      label: 'Plans',
      value: (data?.plans.active ?? 0) + (data?.plans.expired ?? 0),
      secondaryLabel: 'Active',
      secondaryValue: data?.plans.active ?? 0,
    },
    {
      key: 'tickets',
      label: 'Tickets',
      value: openQueue,
      secondaryLabel: 'Open',
      secondaryValue: data?.tickets.open ?? 0,
    },
    {
      key: 'refunds',
      label: 'Refunds',
      value:
        (data?.refunds.pending ?? 0) +
        (data?.refunds.approved ?? 0) +
        (data?.refunds.rejected ?? 0) +
        (data?.refunds.processed ?? 0),
      secondaryLabel: 'Pending',
      secondaryValue: data?.refunds.pending ?? 0,
    },
  ];

  return (
    <AdminShell
      title="Platform Governance Dashboard"
      subtitle="Read-only user insights, subscriptions, support queue, refund status, and audit trail."
    >
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="cb-pane h-32 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {/* 4 Corbel Pastel KPI Tiles */}
          <section
            aria-label="Platform key figures"
            className="col-span-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Link
              href="/admin/users"
              className="cb-tile cb-sky grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                Registered Users{' '}
                <CorbelInfoDot text="Read-only directory of registered marketplace sellers." />
              </h2>
              <div className="flex items-end justify-between gap-3">
                <div className="grid min-w-0 gap-1.5">
                  <p className="text-[28px] font-semibold leading-[1.1] tracking-tight">
                    <CorbelCount value={data?.users.total ?? 0} format={formatNum} />
                  </p>
                  <div className="cb-faint flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3.5 w-3.5" /> {data?.users.active ?? 0} Active
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5" /> {data?.users.suspended ?? 0} Suspended
                    </span>
                  </div>
                </div>
                <CorbelMiniRing share={activeRatio} />
              </div>
            </Link>

            <Link
              href="/admin/plans"
              className="cb-tile cb-mint grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                User Plans{' '}
                <CorbelInfoDot text="Currently active subscriptions across all seller accounts." />
              </h2>
              <div className="flex items-end justify-between gap-3">
                <div className="grid min-w-0 gap-1.5">
                  <p className="text-[28px] font-semibold leading-[1.1] tracking-tight">
                    <CorbelCount value={data?.plans.active ?? 0} format={formatNum} />
                  </p>
                  <p className="cb-faint text-[12px]">
                    Active plans ({data?.plans.expired ?? 0} expired)
                  </p>
                </div>
                <CorbelMiniBars
                  values={[
                    Math.max(1, data?.plans.expired ?? 1),
                    Math.max(1, data?.plans.active ?? 1),
                    Math.max(1, (data?.plans.active ?? 0) + (data?.plans.expired ?? 0)),
                  ]}
                />
              </div>
            </Link>

            <Link
              href="/admin/tickets"
              className="cb-tile cb-lemon grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                Support Queue{' '}
                <CorbelInfoDot text="Open and in-progress customer support tickets." />
              </h2>
              <div className="flex items-end justify-between gap-3">
                <div className="grid min-w-0 gap-1.5">
                  <p className="text-[28px] font-semibold leading-[1.1] tracking-tight">
                    <CorbelCount value={openQueue} format={formatNum} />
                  </p>
                  <p className="cb-faint text-[12px]">
                    {data?.tickets.open ?? 0} Open • {data?.tickets.inProgress ?? 0} In Progress
                  </p>
                </div>
                <CorbelSpark
                  values={[
                    data?.tickets.open ?? 0,
                    data?.tickets.inProgress ?? 0,
                    openQueue,
                  ]}
                />
              </div>
            </Link>

            <Link
              href="/admin/refunds"
              className="cb-tile cb-coral grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                Refund Requests{' '}
                <CorbelInfoDot text="28-hour policy refund requests awaiting Super Admin review." />
              </h2>
              <div className="flex items-end justify-between gap-3">
                <div className="grid min-w-0 gap-1.5">
                  <p className="text-[28px] font-semibold leading-[1.1] tracking-tight">
                    <CorbelCount value={data?.refunds.pending ?? 0} format={formatNum} />
                  </p>
                  <p className="cb-faint text-[12px]">
                    Pending ({data?.refunds.approved ?? 0} Approved / {data?.refunds.rejected ?? 0} Rejected)
                  </p>
                </div>
                <CorbelEqualiser
                  values={[
                    data?.refunds.pending ?? 0,
                    data?.refunds.approved ?? 0,
                    data?.refunds.rejected ?? 0,
                    data?.refunds.processed ?? 0,
                  ]}
                />
              </div>
            </Link>
          </section>

          {/* Corbel Ocean Governance Health Gauge + Gliding Lens Platform Overview */}
          <CorbelLand
            i={1}
            label="Platform SLA index"
            className="cb-ocean col-span-12 flex flex-col p-5 lg:col-span-4"
          >
            <header className="mb-3.5 flex min-h-8 items-center">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Operations Health{' '}
                <CorbelInfoDot text="Reflects active seller ratio, open support backlog, and pending refund queue." />
              </h2>
            </header>
            <CorbelGauge
              score={governanceHealth}
              badgeLabel={openQueue === 0 && (data?.refunds.pending ?? 0) === 0 ? 'CLEAR' : `${openQueue} OPEN`}
            />
            <div className="mt-4 grid gap-1">
              <h3 className="text-sm font-semibold">
                {governanceHealth >= 80 ? 'Queues under control' : 'Attention needed in support & refunds'}
              </h3>
              <p className="cb-muted text-[12.5px]">
                {data?.tickets.open ?? 0} open tickets and {data?.refunds.pending ?? 0} pending refund
                reviews across {data?.users.total ?? 0} sellers.
              </p>
            </div>
            <Link
              href="/admin/tickets"
              className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
            >
              Open support queue <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </CorbelLand>

          <CorbelLand
            i={2}
            label="Platform Operations Overview"
            className="cb-pane col-span-12 p-5 lg:col-span-8"
          >
            <CorbelLensBarChart
              title="Platform Entities"
              tooltipInfo="Live governance counts across sellers, subscriptions, tickets, and refunds."
              subtitle="Hover or select a category to inspect counts"
              items={queueBars}
            />
          </CorbelLand>

          <CorbelLand
            i={3}
            label="Refund Breakdown"
            className="cb-pane col-span-12 p-5 lg:col-span-5"
          >
            <CorbelDonut
              title="Refund Requests Breakdown"
              tooltip="Distribution of 28-hour policy refund requests by review decision."
              totalLabel="Total requests"
              deltaText={`${data?.refunds.pending ?? 0} pending`}
              parts={[
                { label: 'Pending', value: data?.refunds.pending ?? 0 },
                { label: 'Approved', value: data?.refunds.approved ?? 0 },
                { label: 'Processed', value: data?.refunds.processed ?? 0 },
                { label: 'Rejected', value: data?.refunds.rejected ?? 0 },
              ]}
            />
          </CorbelLand>

          <CorbelLand
            i={4}
            label="Platform Activity Overview"
            className="cb-pane col-span-12 p-5 lg:col-span-7"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-(--cb-primary)" /> Platform Activity Overview
              </h2>
              <Link
                href="/admin/audit-logs"
                className="text-xs font-semibold text-(--cb-primary-ink) hover:underline"
              >
                View Full Logs
              </Link>
            </div>
            {data?.recentPlatformActivity?.length ? (
              <div className="divide-y divide-(--cb-line)">
                {data.recentPlatformActivity.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="cb-well rounded-md px-2 py-0.5 text-[11px] font-bold">
                        {item.actorType}
                      </span>
                      <span className="font-semibold truncate">{item.action}</span>
                      <span className="cb-faint text-xs">({item.resourceType})</span>
                    </div>
                    <span className="cb-faint text-xs whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="cb-faint text-sm py-6 text-center">
                No platform audit activity recorded yet.
              </p>
            )}
          </CorbelLand>
        </div>
      )}
    </AdminShell>
  );
}
