'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Link2,
  RefreshCw,
  ShieldCheck,
  Store,
  Unplug,
} from 'lucide-react';
import { UserShell } from '@/components/layouts/user-shell';
import { apiFetch, ApiError } from '@/lib/api-client';

type MpCode = 'AMAZON' | 'FLIPKART' | 'MEESHO' | 'SHOPIFY';

interface MarketplaceCapabilities {
  code: MpCode;
  displayName: string;
  authFlowType: 'OAUTH_2' | 'INTEGRATION_PENDING';
  oauthAvailable: boolean;
  integrationStatus: 'READY' | 'CONFIGURATION_REQUIRED' | 'INTEGRATION_PENDING';
  environmentMode?: 'LIVE' | 'SANDBOX';
  expectedCallbackPath?: string;
  supportsTokenRefresh: boolean;
  requiresDeveloperApproval: boolean;
  approvalDetails: string;
  liveConfigured: boolean;
  appStoreUrl?: string | null;
  missingCredentials: string[];
  configurationIssues?: string[];
}

interface MarketplaceItem {
  code: MpCode;
  displayName: string;
  apiAvailabilityStatus: string;
  apiNote?: string;
  capabilities?: MarketplaceCapabilities;
}

interface SellerAccountItem {
  id: string;
  accountLabel: string;
  externalSellerId: string;
  externalStoreName: string | null;
  storeUrl: string | null;
  environmentMode: 'LIVE' | 'SANDBOX';
  grantedScopes: string | null;
  connectionStatus: 'CONNECTED' | 'DISCONNECTED' | 'REAUTH_REQUIRED' | 'ERROR';
  lastErrorMessage: string | null;
  lastSyncedAt: string | null;
  tokenExpiresAt: string | null;
  marketplace: {
    code: MpCode;
    displayName: string;
  };
}

function SellerAccountsContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const installTriggeredRef = useRef(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const status = searchParams.get('oauthStatus');
    const mp = searchParams.get('marketplace');
    const label = searchParams.get('accountLabel');
    const storeName = searchParams.get('storeName');
    const message = searchParams.get('message');
    if (status === 'connected') {
      const resolvedName = storeName || label || 'Seller Account';
      setFeedback({
        type: 'ok',
        text: `${mp} store "${resolvedName}" is now Connected and verified via official OAuth.`,
      });
      queryClient.invalidateQueries({ queryKey: ['seller-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    } else if (status === 'error') {
      setFeedback({
        type: 'err',
        text: `${mp || 'Marketplace'} authorization failed: ${message || 'Unknown error'}`,
      });
    }
  }, [searchParams, queryClient]);

  const { data: marketplaces } = useQuery({
    queryKey: ['marketplaces'],
    queryFn: () => apiFetch<MarketplaceItem[]>('/marketplaces', { scope: 'user' }),
  });

  const { data: accounts, isLoading } = useQuery({
    queryKey: ['seller-accounts'],
    queryFn: () => apiFetch<SellerAccountItem[]>('/seller-accounts', { scope: 'user' }),
  });

  const startOAuthMutation = useMutation({
    mutationFn: (payload: {
      code: MpCode;
      shopDomain?: string;
      installQuery?: Record<string, string>;
      reconnectAccountId?: string;
    }) =>
      apiFetch<{ authorizationUrl: string }>(`/seller-accounts/oauth/${payload.code}/start`, {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({
          shopDomain: payload.shopDomain,
          installQuery: payload.installQuery,
          reconnectAccountId: payload.reconnectAccountId,
        }),
      }),
    onSuccess: (res) => {
      window.location.href = res.authorizationUrl;
    },
    onError: (err) => {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to start OAuth authorization.',
      });
    },
  });

  // Automatically continue Shopify OAuth when launched from Shopify App Store or a dev store App URL
  useEffect(() => {
    const shop = searchParams.get('shop');
    const oauthStatus = searchParams.get('oauthStatus');
    if (!shop || oauthStatus || installTriggeredRef.current) return;

    installTriggeredRef.current = true;
    const installQuery: Record<string, string> = {};
    for (const key of ['shop', 'hmac', 'timestamp', 'host']) {
      const val = searchParams.get(key);
      if (val) installQuery[key] = val;
    }

    startOAuthMutation.mutate({
      code: 'SHOPIFY',
      shopDomain: shop,
      installQuery: installQuery.hmac ? installQuery : undefined,
    });
  }, [searchParams, startOAuthMutation]);

  const reconnectMutation = useMutation({
    mutationFn: (accountId: string) =>
      apiFetch<{ authorizationUrl: string }>(`/seller-accounts/${accountId}/reconnect`, {
        method: 'POST',
        scope: 'user',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      window.location.href = res.authorizationUrl;
    },
    onError: (err) =>
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to start OAuth reauthorization.',
      }),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/seller-accounts/${id}/disconnect`, { method: 'POST', scope: 'user' }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Seller account disconnected and stored credentials cleared.' });
      queryClient.invalidateQueries({ queryKey: ['seller-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) =>
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to disconnect seller account.',
      }),
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<SellerAccountItem>(`/seller-accounts/${id}/verify`, { method: 'POST', scope: 'user' }),
    onSuccess: (updated) => {
      setFeedback({
        type: updated.connectionStatus === 'CONNECTED' ? 'ok' : 'err',
        text:
          updated.connectionStatus === 'CONNECTED'
            ? `"${updated.accountLabel}" authorization verified cleanly.`
            : updated.lastErrorMessage || `Verification failed (${updated.connectionStatus}).`,
      });
      queryClient.invalidateQueries({ queryKey: ['seller-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
    },
    onError: (err) =>
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Verification failed.' }),
  });

  const attentionNeeded = (accounts || []).filter(
    (a) => a.connectionStatus === 'REAUTH_REQUIRED' || a.connectionStatus === 'ERROR',
  );

  function handleOneClickConnect(mp: MarketplaceItem) {
    if (mp.code === 'SHOPIFY') {
      const appStoreUrl = mp.capabilities?.appStoreUrl;
      if (appStoreUrl) {
        window.location.href = appStoreUrl;
        return;
      }
    }
    startOAuthMutation.mutate({ code: mp.code });
  }

  return (
    <UserShell
      title="Seller Accounts (One-Click OAuth)"
      subtitle="Connect multiple seller accounts securely via official marketplace OAuth authorization."
    >
      <div className="space-y-6">
        {/* Zero Password / Zero Manual Credential Banner */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs text-blue-900 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
          <span>
            <strong>One-Click Official OAuth:</strong> Clicking Connect redirects you to the marketplace&apos;s
            official authorization page where you approve permissions directly. We never ask for marketplace
            passwords or manual API keys, and all OAuth tokens are encrypted server-side with AES-256-GCM.
          </span>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
              }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {attentionNeeded.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-900">
                <p className="font-bold">Account Reauthorization Required</p>
                <p className="text-xs mt-0.5">
                  {attentionNeeded.map((a) => a.accountLabel).join(', ')} require OAuth reauthorization.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => reconnectMutation.mutate(attentionNeeded[0].id)}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Reauthorize Now
            </button>
          </div>
        )}

        {/* Supported Marketplaces Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(marketplaces || []).map((mp) => {
            const caps = mp.capabilities;
            const status = caps?.integrationStatus || 'CONFIGURATION_REQUIRED';
            const mode = caps?.environmentMode || 'SANDBOX';
            const isSandboxMode = mode === 'SANDBOX';
            const isPendingIntegration = status === 'INTEGRATION_PENDING';
            const isShopifyAwaitingAppStore =
              mp.code === 'SHOPIFY' &&
              status === 'READY' &&
              !caps?.appStoreUrl;
            const isReady = Boolean(
              caps?.oauthAvailable &&
              caps?.liveConfigured &&
              status === 'READY',
            );

            return (
              <div
                key={mp.code}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {mp.code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${isSandboxMode
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                      >
                        {mode}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${isReady
                        ? 'bg-emerald-100 text-emerald-700'
                        : isPendingIntegration
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-amber-100 text-amber-800'
                        }`}
                    >
                      {isReady
                        ? isSandboxMode
                          ? 'Sandbox OAuth Ready'
                          : 'Live OAuth Ready'
                        : isPendingIntegration
                          ? 'Integration Pending'
                          : isShopifyAwaitingAppStore
                            ? 'Dev Store Ready · App Store Pending'
                            : mp.code === 'AMAZON' && isSandboxMode
                              ? 'Sandbox Credentials Pending'
                              : 'OAuth Setup Pending'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{mp.displayName}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {caps?.approvalDetails || mp.apiNote}
                  </p>

                  {status === 'CONFIGURATION_REQUIRED' &&
                    (caps?.missingCredentials?.length || caps?.configurationIssues?.length) ? (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[10px] text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-700 flex items-center gap-1">
                        <Info className="h-3 w-3 shrink-0" />{' '}
                        {mp.code === 'AMAZON' && isSandboxMode
                          ? 'Amazon Sandbox Credentials Pending:'
                          : 'Missing / Invalid Server OAuth Keys:'}
                      </p>
                      {caps.missingCredentials?.length ? (
                        <p className="font-mono break-all text-slate-800">
                          {caps.missingCredentials.join(', ')}
                        </p>
                      ) : null}
                      {caps.expectedCallbackPath ? (
                        <p className="text-[10px] text-slate-500">
                          Callback route:{' '}
                          <span className="font-mono break-all">{caps.expectedCallbackPath}</span>
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {isPendingIntegration ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 py-2.5 text-xs font-semibold text-slate-500 cursor-not-allowed"
                  >
                    <Clock className="h-3.5 w-3.5" /> Integration Pending
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isReady || startOAuthMutation.isPending}
                    onClick={() => handleOneClickConnect(mp)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ backgroundColor: isReady ? 'var(--brand-primary)' : '#64748B' }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {isReady
                      ? mp.code === 'SHOPIFY'
                        ? 'Connect Shopify'
                        : isSandboxMode
                          ? 'Connect (Sandbox OAuth)'
                          : 'Connect (Live OAuth)'
                      : isShopifyAwaitingAppStore
                        ? 'Connect Shopify'
                        : mp.code === 'AMAZON' && isSandboxMode
                          ? 'Sandbox Credentials Pending'
                          : 'OAuth Setup Pending'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Connected Seller Accounts Table */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Store className="h-4 w-4 text-blue-600" /> Connected Seller Accounts ({accounts?.length ?? 0})
            </h2>
            <span className="text-xs text-slate-500">
              Multiple accounts per marketplace supported • Encrypted AES-256-GCM tokens
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Account &amp; Store</th>
                  <th className="px-5 py-3">Marketplace</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">External Seller ID</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Last Verified</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                      Loading connected accounts...
                    </td>
                  </tr>
                ) : !accounts?.length ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      No seller accounts connected yet. Click <strong>Connect</strong> on a supported OAuth marketplace above.
                    </td>
                  </tr>
                ) : (
                  accounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{acc.accountLabel}</p>
                        {acc.externalStoreName && (
                          <p className="text-xs text-slate-500">{acc.externalStoreName}</p>
                        )}
                        {acc.lastErrorMessage && (
                          <p className="text-xs text-red-600 mt-0.5">{acc.lastErrorMessage}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{acc.marketplace.displayName}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${acc.environmentMode === 'LIVE'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-800'
                            }`}
                        >
                          {acc.environmentMode}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                        {acc.externalSellerId}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${acc.connectionStatus === 'CONNECTED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : acc.connectionStatus === 'DISCONNECTED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                            }`}
                        >
                          {acc.connectionStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {acc.lastSyncedAt ? new Date(acc.lastSyncedAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {acc.connectionStatus !== 'DISCONNECTED' && (
                          <button
                            type="button"
                            onClick={() => verifyMutation.mutate(acc.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Verify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => reconnectMutation.mutate(acc.id)}
                          disabled={reconnectMutation.isPending}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                        >
                          <Link2 className="h-3.5 w-3.5" /> Reconnect
                        </button>
                        {acc.connectionStatus !== 'DISCONNECTED' && (
                          <button
                            type="button"
                            onClick={() => disconnectMutation.mutate(acc.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                          >
                            <Unplug className="h-3.5 w-3.5" /> Disconnect
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </UserShell>
  );
}

export default function SellerAccountsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading Seller Accounts...</div>}>
      <SellerAccountsContent />
    </Suspense>
  );
}
