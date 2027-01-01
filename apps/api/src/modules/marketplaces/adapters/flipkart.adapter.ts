import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import {
  AccountEnvironmentMode,
  ConnectionStatus,
  ListingStatus,
  MarketplaceCode,
} from '@prisma/client';
import {
  HealthVerificationResult,
  MarketplaceAdapter,
  MarketplaceIntegrationCapabilities,
  MarketplacePublishPayload,
  MarketplacePublishResult,
  OAuthExchangeParams,
  OAuthTokenResult,
} from '../marketplace-adapter.interface';
import {
  evaluateOAuthEnvConfig,
  isValidConfiguredEnvValue,
} from '../marketplace-config.util';

const REQUIRED_ENV_VARS = [
  'FLIPKART_CLIENT_ID',
  'FLIPKART_CLIENT_SECRET',
  'FLIPKART_REDIRECT_URI',
];

export class FlipkartAdapter implements MarketplaceAdapter {
  readonly code = MarketplaceCode.FLIPKART;

  getIntegrationCapabilities(): MarketplaceIntegrationCapabilities {
    const config = evaluateOAuthEnvConfig({
      code: this.code,
      requiredEnvVars: REQUIRED_ENV_VARS,
      redirectUriVar: 'FLIPKART_REDIRECT_URI',
    });
    return {
      code: this.code,
      displayName: 'Flipkart Seller Hub',
      authFlowType: 'OAUTH_2',
      oauthAvailable: true,
      integrationStatus: config.liveConfigured ? 'READY' : 'CONFIGURATION_REQUIRED',
      environmentMode: config.environmentMode,
      expectedCallbackPath: config.expectedCallbackPath,
      supportsTokenRefresh: true,
      requiresDeveloperApproval: true,
      approvalDetails:
        'Uses official Flipkart Seller OAuth 2.0 consent redirect (requires Flipkart Seller Hub app approval and Seller_Api scope).',
      liveConfigured: config.liveConfigured,
      missingCredentials: config.missingCredentials,
      configurationIssues: config.configurationIssues,
      requiredEnvVars: REQUIRED_ENV_VARS,
    };
  }

  getOAuthAuthorizationUrl(state: string): string | null {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) return null;

    const authBase = (process.env.FLIPKART_AUTH_BASE_URL || 'https://api.flipkart.net').replace(
      /\/$/,
      '',
    );
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: process.env.FLIPKART_CLIENT_ID!.trim(),
      redirect_uri: process.env.FLIPKART_REDIRECT_URI!.trim(),
      state,
      scope: 'Seller_Api',
    });
    return `${authBase}/oauth-service/oauth/authorize?${params.toString()}`;
  }

  async exchangeAuthorizationCode(params: OAuthExchangeParams): Promise<OAuthTokenResult> {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      throw new BadRequestException(
        `Flipkart Seller API credentials are missing or invalid. Missing/invalid keys: ${caps.missingCredentials.join(', ')}`,
      );
    }

    const authBase = (process.env.FLIPKART_AUTH_BASE_URL || 'https://api.flipkart.net').replace(
      /\/$/,
      '',
    );
    const basic = Buffer.from(
      `${process.env.FLIPKART_CLIENT_ID!.trim()}:${process.env.FLIPKART_CLIENT_SECRET!.trim()}`,
    ).toString('base64');

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: process.env.FLIPKART_REDIRECT_URI!.trim(),
    });

    const response = await fetch(`${authBase}/oauth-service/oauth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      seller_id?: string;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || !data.access_token) {
      throw new UnauthorizedException(
        data.error_description || data.error || 'Flipkart OAuth token exchange failed',
      );
    }

    const tokenExpiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000);

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenExpiresAt,
      grantedScopes: data.scope || 'Seller_Api',
      externalSellerId: data.seller_id,
      rawCredentials: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        tokenExpiresAt: tokenExpiresAt.toISOString(),
      },
    };
  }

  async refreshCredentials(credentials: Record<string, unknown>): Promise<OAuthTokenResult | null> {
    const refreshToken = String(credentials.refreshToken || '');
    const clientId = process.env.FLIPKART_CLIENT_ID;
    const clientSecret = process.env.FLIPKART_CLIENT_SECRET;
    if (
      !refreshToken ||
      !isValidConfiguredEnvValue(clientId) ||
      !isValidConfiguredEnvValue(clientSecret)
    ) {
      return null;
    }

    const authBase = (process.env.FLIPKART_AUTH_BASE_URL || 'https://api.flipkart.net').replace(
      /\/$/,
      '',
    );
    const basic = Buffer.from(`${clientId!.trim()}:${clientSecret!.trim()}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    const response = await fetch(`${authBase}/oauth-service/oauth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };

    if (!response.ok || !data.access_token) return null;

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
    if (mode === AccountEnvironmentMode.SANDBOX) {
      const token = String(credentials.accessToken || credentials.apiKey || '');
      if (!token) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Flipkart sandbox token missing. Reconnect required.',
        };
      }
      if (token.toLowerCase().includes('expired') || token.toLowerCase().includes('invalid')) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Flipkart sandbox authorization expired or revoked.',
        };
      }
      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        message: '[SANDBOX] Sandbox connection active (not connected to live Flipkart Seller API).',
      };
    }

    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Flipkart Seller API live credentials missing: ${caps.missingCredentials.join(', ')}`,
      };
    }

    let activeCreds = credentials;
    let accessToken = String(activeCreds.accessToken || '');
    const expiresAtStr = activeCreds.tokenExpiresAt ? String(activeCreds.tokenExpiresAt) : null;
    if ((!accessToken || (expiresAtStr && new Date(expiresAtStr).getTime() <= Date.now() + 120_000)) && activeCreds.refreshToken) {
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
        message: 'Flipkart Seller access token missing. Reauthorization required.',
      };
    }

    const apiBase = (
      process.env.FLIPKART_API_BASE_URL || 'https://api.flipkart.net/sellers'
    ).replace(/\/$/, '');

    try {
      const res = await fetch(`${apiBase}/v1/profile`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: `Flipkart Seller API rejected token (HTTP ${res.status}). Reauthorization required.`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: ConnectionStatus.ERROR,
          mode,
          message: `Flipkart Seller API health check failed (HTTP ${res.status}).`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        sellerId?: string;
        businessName?: string;
      };

      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        externalSellerId: data.sellerId,
        externalStoreName: data.businessName,
        refreshedCredentials: activeCreds !== credentials ? activeCreds : undefined,
        tokenExpiresAt: activeCreds.tokenExpiresAt
          ? new Date(String(activeCreds.tokenExpiresAt))
          : undefined,
        message: `Live Flipkart Seller API verified${data.businessName ? ` (${data.businessName})` : ''}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Unable to reach Flipkart Seller API: ${err instanceof Error ? err.message : 'Network error'}`,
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
        errorCode: 'FLK_AUTH_ERROR',
        errorMessage: check.message,
        authError: check.status === ConnectionStatus.REAUTH_REQUIRED,
      };
    }

    if (!payload.mappedFields.hsn_code) {
      return {
        status: ListingStatus.REJECTED,
        errorCode: 'FLK_MISSING_HSN',
        errorMessage: 'Flipkart Listings API v3 requires a valid HSN code.',
      };
    }

    if (mode === AccountEnvironmentMode.LIVE) {
      const apiBase = (
        process.env.FLIPKART_API_BASE_URL || 'https://api.flipkart.net/sellers'
      ).replace(/\/$/, '');
      const accessToken = String(
        check.refreshedCredentials?.accessToken || credentials.accessToken || '',
      );
      const res = await fetch(`${apiBase}/listings/v3`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          [payload.sku]: {
            product_id: payload.sku,
            price: { selling_price: payload.price, currency: payload.currency },
            inventory: { fulfillment_by: 'SELLER', stock_count: payload.stockQuantity },
            ...payload.mappedFields,
          },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          status: res.status === 400 ? ListingStatus.REJECTED : ListingStatus.FAILED,
          errorCode: `FLK_HTTP_${res.status}`,
          errorMessage: JSON.stringify(body),
          authError: res.status === 401 || res.status === 403,
          rawResponse: body,
        };
      }
      return {
        status: ListingStatus.PUBLISHED,
        externalListingId: String(body.listingId || payload.sku),
        rawResponse: body,
      };
    }

    const simulatedId = `FLK-SBX-${payload.sku.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    return {
      status: ListingStatus.PUBLISHED,
      externalListingId: simulatedId,
      externalListingUrl: `https://seller.flipkart.com/listings/${encodeURIComponent(simulatedId)}`,
      rawResponse: {
        mode: 'SANDBOX',
        listingId: simulatedId,
        status: 'ACTIVE_SANDBOX',
      },
    };
  }
}
