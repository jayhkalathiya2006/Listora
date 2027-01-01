'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Check,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  Plus,
  Rocket,
} from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch } from '@/lib/api-client';
import {
  CorbelCount,
  CorbelDelta,
  CorbelDonut,
  CorbelEqualiser,
  CorbelGauge,
  CorbelInfoDot,
  CorbelLand,
  CorbelLensBarChart,
  CorbelMiniBars,
  CorbelMiniRing,
  CorbelSegmented,
  CorbelSheet,
  CorbelSpark,
  formatNum,
  type BarDatum,
} from '@/components/ui/corbel-ui';

interface UserDashboardData {
  metrics: {
    totalProducts: number;
    draftProducts: number;
    totalConnectedAccounts: number;
    attentionAccounts: number;
    publishedListings: number;
    pendingListings: number;
    failedListings: number;
    rejectedListings: number;
    unreadNotifications: number;
  };
  currentSubscription: {
    id: string;
    status: string;
    startsAt: string;
    expiresAt: string | null;
    plan: {
      id: string;
      code: string;
      name: string;
      billingCycle: string;
      isFreePlan: boolean;
    };
  } | null;
  recentActivities: Array<{
    id: string;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

interface ListingSummary {
  id: string;
  status: 'PUBLISHED' | 'PENDING' | 'FAILED' | 'REJECTED';
  marketplace: { code: string; displayName: string };
}

interface MarketplaceRow {
  code: string;
  displayName: string;
  capabilities?: { integrationStatus: string };
}

type DashboardScope = 'all' | 'published' | 'attention';

export default function UserDashboardPage() {
  const [scope, setScope] = useState<DashboardScope>('all');
  const [exported, setExported] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<
    UserDashboardData['recentActivities'][number] | null
  >(null);

  const { data, isLoading } = useQuery({
    queryKey: ['user-dashboard'],
    queryFn: () => apiFetch<UserDashboardData>('/users/dashboard', { scope: 'user' }),
  });

  const { data: listings } = useQuery({
    queryKey: ['dashboard-listings-overview'],
    queryFn: () => apiFetch<ListingSummary[]>('/listings', { scope: 'user' }),
  });

  const { data: marketplaces } = useQuery({
    queryKey: ['dashboard-marketplaces-overview'],
    queryFn: () => apiFetch<MarketplaceRow[]>('/marketplaces', { scope: 'user' }),
  });

  const m = data?.metrics;

  const readinessScore = useMemo(() => {
    if (!m) return 0;
    let score = 0;
    if (data?.currentSubscription?.status === 'ACTIVE') score += 25;
    if (m.totalProducts > 0) score += 25;
    if (m.totalConnectedAccounts > 0 && m.attentionAccounts === 0) score += 25;
    else if (m.totalConnectedAccounts > 0) score += 12;

    const totalListings =
      m.publishedListings + m.pendingListings + m.failedListings + m.rejectedListings;
    if (totalListings > 0) {
      score += Math.round((m.publishedListings / totalListings) * 25);
    } else if (m.totalProducts > m.draftProducts) {
      score += 15;
    }
    return Math.min(100, score);
  }, [data?.currentSubscription?.status, m]);

  const channelBars: BarDatum[] = useMemo(() => {
    const labelMap: Record<string, string> = {
      AMAZON: 'Amazon',
      FLIPKART: 'Flipkart',
      MEESHO: 'Meesho',
      SHOPIFY: 'Shopify',
    };
    const baseCodes = (marketplaces || []).length
      ? marketplaces!.map((mp) => ({
          code: mp.code,
          label: labelMap[mp.code] || mp.displayName?.split(' ')[0] || mp.code,
        }))
      : [
          { code: 'AMAZON', label: 'Amazon' },
          { code: 'FLIPKART', label: 'Flipkart' },
          { code: 'MEESHO', label: 'Meesho' },
          { code: 'SHOPIFY', label: 'Shopify' },
        ];

    return baseCodes.map((mp) => {
      const matching = (listings || []).filter((l) => l.marketplace?.code === mp.code);
      const published = matching.filter((l) => l.status === 'PUBLISHED').length;
      const attention = matching.filter(
        (l) => l.status === 'PENDING' || l.status === 'FAILED' || l.status === 'REJECTED',
      ).length;
      const value =
        scope === 'published' ? published : scope === 'attention' ? attention : matching.length;
      return {
        key: mp.code,
        label: mp.label,
        value,
        secondaryLabel: scope === 'attention' ? 'Total' : 'Published',
        secondaryValue: scope === 'attention' ? matching.length : published,
        note: mp.code,
      };
    });
  }, [listings, marketplaces, scope]);

  const totalIssueCount =
    (m?.pendingListings ?? 0) + (m?.failedListings ?? 0) + (m?.rejectedListings ?? 0);

  const exportDashboardCsv = () => {
    if (!m) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Products', m.totalProducts],
      ['Draft Products', m.draftProducts],
      ['Connected Seller Accounts', m.totalConnectedAccounts],
      ['Accounts Needing Reauthorization', m.attentionAccounts],
      ['Published Listings', m.publishedListings],
      ['Pending Listings', m.pendingListings],
      ['Failed Listings', m.failedListings],
      ['Rejected Listings', m.rejectedListings],
      ['Catalog Readiness Score', readinessScore],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `seller-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore sandbox download restriction
    }
    setExported(true);
    window.setTimeout(() => setExported(false), 1600);
  };

  const readyProducts = Math.max(0, (m?.totalProducts ?? 0) - (m?.draftProducts ?? 0));
  const totalAccounts = (m?.totalConnectedAccounts ?? 0) + (m?.attentionAccounts ?? 0);
  const healthyRatio = totalAccounts > 0 ? (m?.totalConnectedAccounts ?? 0) / totalAccounts : 0;

  return (
    <UserShell
      title="Seller Dashboard"
      subtitle="Overview of your product catalog, connected marketplaces, listings, and active subscription."
      unreadNotifications={m?.unreadNotifications || 0}
    >
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="cb-pane h-32 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Top Scope Filter & Quick Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <CorbelSegmented<DashboardScope>
              tabs
              label="Listing overview filter"
              items={[
                { id: 'all', label: 'Overview' },
                { id: 'published', label: 'Published' },
                { id: 'attention', label: 'Queue & Issues' },
              ]}
              value={scope}
              onChange={setScope}
            />

            <p className="cb-faint hidden items-center gap-1.5 text-[12.5px] xl:flex">
              <Clock size={15} aria-hidden="true" /> Live workspace totals
            </p>

            <div className="flex flex-wrap gap-2">
              <Link href="/products/new" className="cb-btn">
                <Plus size={15} aria-hidden="true" /> Quick Add Product
              </Link>
              <Link href="/products/import" className="cb-btn">
                <FileSpreadsheet size={15} aria-hidden="true" /> Bulk CSV / Excel Upload
              </Link>
              <Link href="/publish" className="cb-btn">
                <Rocket size={15} aria-hidden="true" /> Quick Bulk Listing
              </Link>
              <button type="button" onClick={exportDashboardCsv} className="cb-btn cb-btn-ink">
                {exported ? <Check size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
                Export
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-4">
            {/* 4 Corbel Solid Pastel KPI Tiles */}
            <section
              aria-label="Key figures"
              className="col-span-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <article className="cb-tile cb-sky grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5">
                <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                  Total Products{' '}
                  <CorbelInfoDot text="All products created manually or imported from Excel/CSV." />
                </h2>
                <div className="flex items-end justify-between gap-3">
                  <div className="grid min-w-0 gap-2">
                    <p className="whitespace-nowrap text-[28px] font-semibold leading-[1.1] tracking-tight">
                      <CorbelCount value={m?.totalProducts ?? 0} format={formatNum} />
                    </p>
                    <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
                      <CorbelDelta label={`${readyProducts} ready`} />
                      <span>{m?.draftProducts ?? 0} saved as drafts</span>
                    </p>
                  </div>
                  <CorbelMiniBars values={[readyProducts || 1, m?.draftProducts || 1, m?.totalProducts || 1]} />
                </div>
                <Link
                  href="/products"
                  className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-(--cb-line-2) pt-2.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
                >
                  Open catalog
                </Link>
              </article>

              <article className="cb-tile cb-mint grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5">
                <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                  Published Listings{' '}
                  <CorbelInfoDot text="Listings synced across your connected marketplace accounts." />
                </h2>
                <div className="flex items-end justify-between gap-3">
                  <div className="grid min-w-0 gap-2">
                    <p className="whitespace-nowrap text-[28px] font-semibold leading-[1.1] tracking-tight">
                      <CorbelCount value={m?.publishedListings ?? 0} format={formatNum} />
                    </p>
                    <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
                      <CorbelDelta label={`${channelBars.reduce((s, b) => s + b.value, 0)} total`} />
                      <span>Across connected accounts</span>
                    </p>
                  </div>
                  <CorbelSpark
                    values={[
                      readyProducts,
                      m?.pendingListings ?? 0,
                      m?.publishedListings ?? 0,
                      (m?.publishedListings ?? 0) + readyProducts,
                    ]}
                  />
                </div>
                <Link
                  href="/listings"
                  className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-(--cb-line-2) pt-2.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
                >
                  See listings
                </Link>
              </article>

              <article className="cb-tile cb-lemon grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5">
                <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                  Seller Accounts{' '}
                  <CorbelInfoDot text="Authorized marketplace store connections via One-Click OAuth." />
                </h2>
                <div className="flex items-end justify-between gap-3">
                  <div className="grid min-w-0 gap-2">
                    <p className="whitespace-nowrap text-[28px] font-semibold leading-[1.1] tracking-tight">
                      <CorbelCount value={m?.totalConnectedAccounts ?? 0} format={formatNum} />
                    </p>
                    <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
                      <CorbelDelta
                        down={(m?.attentionAccounts ?? 0) > 0}
                        label={
                          (m?.attentionAccounts ?? 0) > 0
                            ? `${m?.attentionAccounts} attention`
                            : 'Healthy'
                        }
                      />
                    </p>
                  </div>
                  <CorbelMiniRing share={healthyRatio} />
                </div>
                <Link
                  href="/seller-accounts"
                  className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-(--cb-line-2) pt-2.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
                >
                  Manage stores
                </Link>
              </article>

              <article className="cb-tile cb-coral grid min-w-0 gap-3 px-5 pb-4 pt-4.5 shadow-sm transition-transform hover:-translate-y-0.5">
                <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
                  Pending &amp; Failed{' '}
                  <CorbelInfoDot text="Listings waiting to sync, failed, or rejected by validation." />
                </h2>
                <div className="flex items-end justify-between gap-3">
                  <div className="grid min-w-0 gap-2">
                    <p className="whitespace-nowrap text-[28px] font-semibold leading-[1.1] tracking-tight">
                      <CorbelCount value={totalIssueCount} format={formatNum} />
                    </p>
                    <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
                      <span>
                        {m?.pendingListings ?? 0} pending · {m?.failedListings ?? 0} failed ·{' '}
                        {m?.rejectedListings ?? 0} rejected
                      </span>
                    </p>
                  </div>
                  <CorbelEqualiser
                    values={[
                      m?.pendingListings ?? 0,
                      m?.failedListings ?? 0,
                      m?.rejectedListings ?? 0,
                      m?.publishedListings ?? 0,
                      m?.totalProducts ?? 0,
                    ]}
                  />
                </div>
                <Link
                  href="/listings"
                  className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-(--cb-line-2) pt-2.5 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
                >
                  Review &amp; retry
                </Link>
              </article>
            </section>

            {/* Corbel Ocean Readiness Gauge (4 cols) + Corbel Gliding Lens Marketplace Chart (8 cols) */}
            <CorbelLand
              i={1}
              label="Workspace readiness"
              className="cb-ocean col-span-12 flex flex-col p-5 lg:col-span-4"
            >
              <header className="mb-3.5 flex min-h-8 items-center">
                <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  Workspace readiness{' '}
                  <CorbelInfoDot text="Calculated from your active subscription, product catalog, connected accounts, and publish success ratio." />
                </h2>
              </header>
              <CorbelGauge
                score={readinessScore}
                badgeLabel={data?.currentSubscription?.status || 'FREE'}
              />
              <div className="mt-4 grid gap-1">
                <h3 className="text-sm font-semibold">
                  {readinessScore >= 75
                    ? 'Ready for multi-channel publishing'
                    : 'Complete setup steps to publish faster'}
                </h3>
                <p className="cb-muted text-[12.5px]">
                  {m?.totalProducts ?? 0} catalog products, {m?.totalConnectedAccounts ?? 0}{' '}
                  connected seller accounts, and {m?.publishedListings ?? 0} published listings.
                </p>
              </div>
              <Link
                href={(m?.totalConnectedAccounts ?? 0) === 0 ? '/seller-accounts' : '/publish'}
                className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12.5px] font-semibold underline decoration-(--cb-line-2) underline-offset-[3px] hover:decoration-current"
              >
                {(m?.totalConnectedAccounts ?? 0) === 0
                  ? 'Connect seller account'
                  : 'Launch Smart Publish'}{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </CorbelLand>

            <CorbelLand
              i={2}
              label="Marketplace distribution"
              className="cb-pane col-span-12 p-5 lg:col-span-8"
            >
              <CorbelLensBarChart
                title="Marketplace Listings"
                tooltipInfo="Real listing volume across Amazon, Flipkart, Meesho, and Shopify."
                subtitle={
                  scope === 'published'
                    ? 'Showing published listings'
                    : scope === 'attention'
                      ? 'Showing pending, failed & rejected listings'
                      : `${(listings || []).length} total tracked listings`
                }
                items={channelBars}
              />
            </CorbelLand>

            {/* Current Plan & Expiry (5 cols) + Corbel Listing Status Split Donut (7 cols) */}
            <CorbelLand
              i={3}
              label="Current Plan & Expiry"
              className="cb-pane col-span-12 p-5 lg:col-span-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <CreditCard size={16} aria-hidden="true" /> Current Plan &amp; Expiry
                </h2>
                <Link
                  href="/subscription"
                  className="text-xs font-semibold text-(--cb-primary-ink) hover:underline"
                >
                  Manage Plan
                </Link>
              </div>

              {data?.currentSubscription ? (
                <div className="cb-well rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold">
                      {data.currentSubscription.plan.name}
                    </span>
                    <span className="rounded-full bg-(--cb-up-soft) px-2.5 py-0.5 text-xs font-semibold text-(--cb-up)">
                      {data.currentSubscription.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="cb-faint">Start Date</p>
                      <p className="font-semibold mt-0.5">
                        {new Date(data.currentSubscription.startsAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      <p className="cb-faint">Expiry Date</p>
                      <p className="font-semibold mt-0.5">
                        {data.currentSubscription.expiresAt
                          ? new Date(data.currentSubscription.expiresAt).toLocaleDateString()
                          : 'No fixed expiry'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-(--cb-warn-soft) p-4 text-sm text-(--cb-warn)">
                  No active plan assigned. Visit Pricing &amp; Plan to choose a plan.
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Link href="/subscription" className="cb-btn cb-btn-sm">
                  Plans &amp; Invoices
                </Link>
                <Link href="/support" className="cb-btn cb-btn-sm">
                  Contact Support
                </Link>
              </div>
            </CorbelLand>

            <CorbelLand
              i={4}
              label="Listing Status Split"
              className="cb-pane col-span-12 p-5 lg:col-span-7"
            >
              <CorbelDonut
                title="Listing Status Split"
                tooltip="Current status across all listing attempts in the platform."
                totalLabel="Tracked listings"
                deltaText={`${m?.publishedListings ?? 0} live synced`}
                parts={[
                  { label: 'Published', value: m?.publishedListings ?? 0 },
                  { label: 'Pending queue', value: m?.pendingListings ?? 0 },
                  { label: 'Failed / Rejected', value: (m?.failedListings ?? 0) + (m?.rejectedListings ?? 0) },
                ]}
              />
            </CorbelLand>

            {/* Recent Activities */}
            <CorbelLand
              i={5}
              label="Recent Activities"
              className="cb-pane col-span-12 overflow-hidden p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <Activity size={16} aria-hidden="true" /> Recent Activities
                </h2>
                <span className="cb-faint text-xs">Click any row for details</span>
              </div>
              {data?.recentActivities?.length ? (
                <div className="divide-y divide-(--cb-line)">
                  {data.recentActivities.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => setSelectedActivity(act)}
                      className="cb-row flex w-full items-center justify-between gap-4 rounded-xl px-2 py-3 text-left text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{act.action.replace(/_/g, ' ')}</p>
                        <p className="cb-faint text-xs">Resource: {act.resourceType}</p>
                      </div>
                      <span className="cb-faint text-xs whitespace-nowrap">
                        {new Date(act.createdAt).toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="cb-faint py-6 text-center text-sm">No recent activity logged yet.</p>
              )}
            </CorbelLand>
          </div>
        </div>
      )}

      {/* Corbel Drawer Sheet for Activity Inspection */}
      <CorbelSheet
        open={Boolean(selectedActivity)}
        onClose={() => setSelectedActivity(null)}
        title={selectedActivity ? selectedActivity.action.replace(/_/g, ' ') : 'Activity'}
        footer={
          <button
            type="button"
            className="cb-btn cb-btn-ink cb-btn-sm"
            onClick={() => setSelectedActivity(null)}
          >
            Done
          </button>
        }
      >
        {selectedActivity && (
          <>
            <div className="cb-well rounded-[14px] p-3.5 text-xs space-y-1.5">
              <p className="cb-faint font-semibold uppercase">Event Summary</p>
              <p>
                <strong>Resource Type:</strong> {selectedActivity.resourceType}
              </p>
              {selectedActivity.resourceId && (
                <p className="font-mono break-all">
                  <strong>Resource ID:</strong> {selectedActivity.resourceId}
                </p>
              )}
              <p>
                <strong>Timestamp:</strong>{' '}
                {new Date(selectedActivity.createdAt).toLocaleString()}
              </p>
            </div>
            {selectedActivity.metadata && (
              <div className="cb-well rounded-[14px] p-3.5 text-xs space-y-1.5">
                <p className="cb-faint font-semibold uppercase">Event Metadata</p>
                <pre className="cb-scroll overflow-x-auto font-mono text-[11px] leading-relaxed">
                  {JSON.stringify(selectedActivity.metadata, null, 2)}
                </pre>
              </div>
            )}
          </>
        )}
      </CorbelSheet>
    </UserShell>
  );
}
