import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import {
  AccountEnvironmentMode,
  ConnectionStatus,
  ListingStatus,
  MarketplaceCode,
} from '@prisma/client';
import {
  MarketplaceAdapter,
  MarketplaceIntegrationCapabilities,
  MarketplacePublishPayload,
  MarketplacePublishResult,
  HealthVerificationResult,
  OAuthExchangeParams,
  OAuthTokenResult,
} from '../marketplace-adapter.interface';
import {
  evaluateOAuthEnvConfig,
  isValidConfiguredEnvValue,
} from '../marketplace-config.util';

const REQUIRED_ENV_VARS = [
  'AMAZON_SP_APP_ID',
  'AMAZON_LWA_CLIENT_ID',
  'AMAZON_LWA_CLIENT_SECRET',
  'AMAZON_SP_REDIRECT_URI',
];

export class AmazonAdapter implements MarketplaceAdapter {
  readonly code = MarketplaceCode.AMAZON;

  private getSpApiEndpoint(mode: AccountEnvironmentMode): string {
    if (mode === AccountEnvironmentMode.SANDBOX) {
      return (
        process.env.AMAZON_SP_SANDBOX_ENDPOINT || 'https://sandbox.sellingpartnerapi-eu.amazon.com'
      ).replace(/\/$/, '');
    }
    return (
      process.env.AMAZON_SP_API_ENDPOINT || 'https://sellingpartnerapi-eu.amazon.com'
    ).replace(/\/$/, '');
  }

  getIntegrationCapabilities(): MarketplaceIntegrationCapabilities {
    const config = evaluateOAuthEnvConfig({
      code: this.code,
      requiredEnvVars: REQUIRED_ENV_VARS,
      redirectUriVar: 'AMAZON_SP_REDIRECT_URI',
    });
    const isLiveEnv = config.environmentMode === AccountEnvironmentMode.LIVE;

    return {
      code: this.code,
      displayName: 'Amazon Seller Central',
      authFlowType: 'OAUTH_2',
      oauthAvailable: true,
      integrationStatus: config.liveConfigured ? 'READY' : 'CONFIGURATION_REQUIRED',
      environmentMode: config.environmentMode,
      expectedCallbackPath: config.expectedCallbackPath,
      supportsTokenRefresh: true,
      requiresDeveloperApproval: true,
      approvalDetails: isLiveEnv
        ? 'Uses official Amazon LWA OAuth 2.0 consent redirect (Production SP-API mode).'
        : 'Uses official Amazon LWA OAuth 2.0 Sandbox consent redirect (version=beta; does not connect production seller accounts).',
      liveConfigured: config.liveConfigured,
      missingCredentials: config.missingCredentials,
      configurationIssues: config.configurationIssues,
      requiredEnvVars: REQUIRED_ENV_VARS,
    };
  }

  getOAuthAuthorizationUrl(state: string): string | null {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) return null;

    const redirectUri = process.env.AMAZON_SP_REDIRECT_URI!.trim();
    const base = (
      process.env.AMAZON_SELLER_CENTRAL_URL || 'https://sellercentral.amazon.in'
    ).replace(/\/$/, '');

    const params = new URLSearchParams({
      application_id: process.env.AMAZON_SP_APP_ID!.trim(),
      state,
      redirect_uri: redirectUri,
    });

    // Amazon SP-API requires version=beta for draft/sandbox OAuth authorization
    if (process.env.MARKETPLACE_MODE !== 'live') {
      params.set('version', 'beta');
    }

    return `${base}/apps/authorize/consent?${params.toString()}`;
  }

  async exchangeAuthorizationCode(params: OAuthExchangeParams): Promise<OAuthTokenResult> {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      throw new BadRequestException(
        `Amazon SP-API OAuth credentials are missing or invalid. Missing/invalid keys: ${caps.missingCredentials.join(', ')}`,
      );
    }

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: process.env.AMAZON_SP_REDIRECT_URI!.trim(),
      client_id: process.env.AMAZON_LWA_CLIENT_ID!.trim(),
      client_secret: process.env.AMAZON_LWA_CLIENT_SECRET!.trim(),
    });

    const response = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || !data.access_token) {
      throw new UnauthorizedException(
        data.error_description || data.error || 'Amazon LWA authorization code exchange failed',
      );
    }

    const tokenExpiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000);

    const sellingPartnerId = params.query?.selling_partner_id;

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenExpiresAt,
      grantedScopes: 'sellingpartnerapi::listings sellingpartnerapi::sellers',
      externalSellerId: sellingPartnerId,
      rawCredentials: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        sellingPartnerId,
        tokenExpiresAt: tokenExpiresAt.toISOString(),
      },
    };
  }

  async refreshCredentials(credentials: Record<string, unknown>): Promise<OAuthTokenResult | null> {
    const refreshToken = String(credentials.refreshToken || '');
    const clientId = process.env.AMAZON_LWA_CLIENT_ID;
    const clientSecret = process.env.AMAZON_LWA_CLIENT_SECRET;
    if (
      !refreshToken ||
      !isValidConfiguredEnvValue(clientId) ||
      !isValidConfiguredEnvValue(clientSecret)
    ) {
      return null;
    }

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId!.trim(),
      client_secret: clientSecret!.trim(),
    });

    const response = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };

    if (!response.ok || !data.access_token) {
      return null;
    }

    const tokenExpiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000);

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      tokenExpiresAt,
      rawCredentials: {
        ...credentials,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        tokenExpiresAt: tokenExpiresAt.toISOString(),
      },
    };
  }

  async verifyConnection(
    credentials: Record<string, unknown>,
    mode: AccountEnvironmentMode = AccountEnvironmentMode.SANDBOX,
  ): Promise<HealthVerificationResult> {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Amazon SP-API OAuth credentials missing or placeholder: ${caps.missingCredentials.join(', ')}`,
      };
    }

    let activeCreds = credentials;
    let accessToken = String(activeCreds.accessToken || '');
    const expiresAtStr = activeCreds.tokenExpiresAt ? String(activeCreds.tokenExpiresAt) : null;
    const isNearExpiry =
      !expiresAtStr || new Date(expiresAtStr).getTime() <= Date.now() + 2 * 60 * 1000;

    if ((!accessToken || isNearExpiry) && activeCreds.refreshToken) {
      const refreshed = await this.refreshCredentials(activeCreds);
      if (refreshed) {
        activeCreds = refreshed.rawCredentials;
        accessToken = refreshed.accessToken;
      }
    }

    if (!accessToken) {
      return {
        ok: false,
        status: ConnectionStatus.REAUTH_REQUIRED,
        mode,
        message: 'Amazon LWA access token missing or could not be refreshed. Reauthorization required.',
      };
    }

    const endpoint = this.getSpApiEndpoint(mode);

    try {
      const res = await fetch(`${endpoint}/sellers/v1/marketplaceParticipations`, {
        method: 'GET',
        headers: {
          'x-amz-access-token': accessToken,
          Accept: 'application/json',
        },
      });

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: `Amazon SP-API (${mode}) rejected authorization (HTTP ${res.status}). Reauthorization required.`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: ConnectionStatus.ERROR,
          mode,
          message: `Amazon SP-API (${mode}) verification failed with HTTP ${res.status}.`,
        };
      }

      const json = (await res.json().catch(() => ({}))) as {
        payload?: Array<{ marketplace?: { id?: string; name?: string } }>;
      };
      const firstMp = json.payload?.[0]?.marketplace;

      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        externalStoreName: firstMp?.name,
        refreshedCredentials: activeCreds !== credentials ? activeCreds : undefined,
        tokenExpiresAt: activeCreds.tokenExpiresAt
          ? new Date(String(activeCreds.tokenExpiresAt))
          : undefined,
        message:
          mode === AccountEnvironmentMode.SANDBOX
            ? `Amazon Sandbox SP-API OAuth verified${firstMp?.name ? ` (${firstMp.name})` : ''} — Sandbox mode (not a live production seller connection).`
            : `Live Amazon SP-API connection verified${firstMp?.name ? ` (${firstMp.name})` : ''}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Unable to reach Amazon SP-API (${mode}): ${err instanceof Error ? err.message : 'Network error'}`,
      };
    }
  }

  async publishListing(
    credentials: Record<string, unknown>,
    payload: MarketplacePublishPayload,
    mode: AccountEnvironmentMode = AccountEnvironmentMode.SANDBOX,
  ): Promise<MarketplacePublishResult> {
    const check = await this.verifyConnection(credentials, mode);
    if (!check.ok) {
      return {
        status: ListingStatus.FAILED,
        errorCode: 'AMZ_AUTH_EXPIRED',
        errorMessage: check.message,
        authError: check.status === ConnectionStatus.REAUTH_REQUIRED,
      };
    }

    if (!payload.mappedFields.brand || !payload.mappedFields.item_name) {
      return {
        status: ListingStatus.REJECTED,
        errorCode: 'AMZ_MISSING_REQUIRED_ATTR',
        errorMessage: 'Amazon SP-API requires item_name and brand for this product type.',
      };
    }

    const endpoint = this.getSpApiEndpoint(mode);
    const sellerId = String(credentials.sellingPartnerId || '');
    const accessToken = String(
      check.refreshedCredentials?.accessToken || credentials.accessToken || '',
    );

    if (!sellerId) {
      return {
        status: ListingStatus.FAILED,
        errorCode: 'AMZ_MISSING_SELLER_ID',
        errorMessage: 'Missing Amazon selling_partner_id on connected account.',
      };
    }

    const res = await fetch(
      `${endpoint}/listings/2021-08-01/items/${encodeURIComponent(sellerId)}/${encodeURIComponent(payload.sku)}`,
      {
        method: 'PUT',
        headers: {
          'x-amz-access-token': accessToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          productType: payload.targetCategoryCode,
          requirements: 'LISTING',
          attributes: payload.mappedFields,
        }),
      },
    );

    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        status: res.status === 400 ? ListingStatus.REJECTED : ListingStatus.FAILED,
        errorCode: `AMZ_HTTP_${res.status}`,
        errorMessage: JSON.stringify(body),
        authError: res.status === 401 || res.status === 403,
        rawResponse: body,
      };
    }

    return {
      status: ListingStatus.PUBLISHED,
      externalListingId: String(body.submissionId || payload.sku),
      rawResponse: body,
    };
  }
}
