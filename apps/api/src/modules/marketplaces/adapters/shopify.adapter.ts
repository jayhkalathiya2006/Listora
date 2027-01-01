import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import {
  AccountEnvironmentMode,
  ConnectionStatus,
  ListingStatus,
  MarketplaceCode,
} from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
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
  'SHOPIFY_CLIENT_ID',
  'SHOPIFY_CLIENT_SECRET',
  'SHOPIFY_REDIRECT_URI',
];

const MYSHOPIFY_DOMAIN_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/;

export class ShopifyAdapter implements MarketplaceAdapter {
  readonly code = MarketplaceCode.SHOPIFY;

  static normalizeAndValidateShopDomain(rawDomain?: string): string {
    const cleaned = (rawDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    if (!MYSHOPIFY_DOMAIN_REGEX.test(cleaned)) {
      throw new BadRequestException(
        'Invalid Shopify store domain. Must match "<store-name>.myshopify.com".',
      );
    }
    return cleaned;
  }

  getIntegrationCapabilities(): MarketplaceIntegrationCapabilities {
    const config = evaluateOAuthEnvConfig({
      code: this.code,
      requiredEnvVars: REQUIRED_ENV_VARS,
      redirectUriVar: 'SHOPIFY_REDIRECT_URI',
    });
    return {
      code: this.code,
      displayName: 'Shopify Storefront',
      authFlowType: 'OAUTH_2',
      oauthAvailable: true,
      integrationStatus: config.liveConfigured ? 'READY' : 'CONFIGURATION_REQUIRED',
      environmentMode: config.environmentMode,
      expectedCallbackPath: config.expectedCallbackPath,
      supportsTokenRefresh: true,
      requiresDeveloperApproval: true,
      approvalDetails:
        'Direct Shopify OAuth 2.0 installation and authorization — select your store directly on Shopify with HMAC-SHA256 verification.',
      liveConfigured: config.liveConfigured,
      missingCredentials: config.missingCredentials,
      configurationIssues: config.configurationIssues,
      requiredEnvVars: REQUIRED_ENV_VARS,
    };
  }

  getOAuthAuthorizationUrl(state: string, extra?: { shopDomain?: string }): string | null {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) return null;

    const scopes = (process.env.SHOPIFY_SCOPES || 'read_products,write_products,write_inventory').trim();
    const params = new URLSearchParams({
      client_id: process.env.SHOPIFY_CLIENT_ID!.trim(),
      scope: scopes,
      redirect_uri: process.env.SHOPIFY_REDIRECT_URI!.trim(),
      state,
    });

    if (extra?.shopDomain) {
      const shop = ShopifyAdapter.normalizeAndValidateShopDomain(extra.shopDomain);
      return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
    }

    // Domainless Shopify Admin OAuth URL lets Shopify handle merchant login and store selection
    return `https://admin.shopify.com/admin/oauth/authorize?${params.toString()}`;
  }

  verifyCallbackSignature(query: Record<string, string>): boolean {
    const secret = process.env.SHOPIFY_CLIENT_SECRET;
    const providedHmac = query.hmac;
    if (!isValidConfiguredEnvValue(secret) || !providedHmac || !/^[0-9a-f]{64}$/i.test(providedHmac)) {
      return false;
    }

    const entries = Object.keys(query)
      .filter((k) => k !== 'hmac' && k !== 'signature')
      .sort()
      .map((k) => `${k}=${query[k]}`)
      .join('&');

    const computed = createHmac('sha256', secret!.trim()).update(entries).digest('hex');
    const providedBuf = Buffer.from(providedHmac, 'hex');
    const computedBuf = Buffer.from(computed, 'hex');

    if (providedBuf.length === 0 || providedBuf.length !== computedBuf.length) {
      return false;
    }
    return timingSafeEqual(providedBuf, computedBuf);
  }

  async exchangeAuthorizationCode(params: OAuthExchangeParams): Promise<OAuthTokenResult> {
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      throw new BadRequestException(
        `Shopify live OAuth credentials not configured. Missing: ${caps.missingCredentials.join(', ')}`,
      );
    }

    const shop = ShopifyAdapter.normalizeAndValidateShopDomain(
      params.shopDomain || params.query?.shop,
    );

    const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: process.env.SHOPIFY_CLIENT_ID!.trim(),
        client_secret: process.env.SHOPIFY_CLIENT_SECRET!.trim(),
        code: params.code,
        expiring: 1,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || !data.access_token) {
      throw new UnauthorizedException(
        data.error_description || data.error || 'Shopify OAuth access_token exchange failed',
      );
    }

    const tokenExpiresAt = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null;

    // Verify token immediately against Shopify GraphQL Admin API to obtain real shop identity
    const verified = await this.verifyConnection(
      { accessToken: data.access_token, shopDomain: shop, oauthVerified: true },
      AccountEnvironmentMode.LIVE,
    );

    if (!verified.ok) {
      throw new UnauthorizedException(verified.message);
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenExpiresAt,
      grantedScopes: data.scope || 'read_products,write_products,write_inventory',
      externalSellerId: verified.externalSellerId || shop,
      externalStoreName: verified.externalStoreName || shop,
      storeUrl: `https://${shop}`,
      rawCredentials: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        tokenExpiresAt: tokenExpiresAt ? tokenExpiresAt.toISOString() : null,
        shopDomain: shop,
        scope: data.scope,
        oauthVerified: true,
      },
    };
  }

  async refreshCredentials(credentials: Record<string, unknown>): Promise<OAuthTokenResult | null> {
    const refreshToken = String(credentials.refreshToken || '');
    const shopDomain = credentials.shopDomain
      ? ShopifyAdapter.normalizeAndValidateShopDomain(String(credentials.shopDomain))
      : null;
    const clientId = process.env.SHOPIFY_CLIENT_ID?.trim();
    const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
    if (!refreshToken || !shopDomain || !clientId || !clientSecret) {
      return null;
    }

    const response = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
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
      : null;

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      tokenExpiresAt,
      rawCredentials: {
        ...credentials,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        tokenExpiresAt: tokenExpiresAt ? tokenExpiresAt.toISOString() : null,
      },
    };
  }

  async verifyConnection(
    credentials: Record<string, unknown>,
    mode: AccountEnvironmentMode = AccountEnvironmentMode.SANDBOX,
  ): Promise<HealthVerificationResult> {
    if (mode === AccountEnvironmentMode.SANDBOX && credentials.oauthVerified !== true) {
      const token = String(credentials.accessToken || credentials.adminToken || '');
      if (!token) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Shopify sandbox access token missing.',
        };
      }
      if (token.toLowerCase().includes('expired') || token.toLowerCase().includes('revoked')) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Shopify sandbox app token revoked or uninstalled.',
        };
      }
      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        message: '[SANDBOX] Sandbox connection active (not connected to live Shopify Admin API).',
      };
    }

    // LIVE MODE — NEVER SIMULATED
    const accessToken = String(credentials.accessToken || '');
    const shopDomain = credentials.shopDomain
      ? ShopifyAdapter.normalizeAndValidateShopDomain(String(credentials.shopDomain))
      : null;

    if (!accessToken || !shopDomain) {
      return {
        ok: false,
        status: ConnectionStatus.REAUTH_REQUIRED,
        mode,
        message: 'Missing Shopify accessToken or myshopify.com domain. Please reauthorize store.',
      };
    }

    const apiVersion = process.env.SHOPIFY_API_VERSION || '2026-10';

    try {
      const res = await fetch(`https://${shopDomain}/admin/api/${apiVersion}/graphql.json`, {
        method: 'POST',
        headers: {
          'X-Shopify-Access-Token': accessToken,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: '{ shop { id name myshopifyDomain } }',
        }),
      });

      if (res.status === 401 || res.status === 403) {
        const errBody = await res.text().catch(() => '');
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: `Shopify Admin API rejected token (HTTP ${res.status})${errBody ? `: ${errBody.slice(0, 180)}` : '. App may have been uninstalled; reauthorize required.'}`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: ConnectionStatus.ERROR,
          mode,
          message: `Shopify Admin GraphQL API verification failed (HTTP ${res.status}).`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        data?: { shop?: { id?: string; name?: string; myshopifyDomain?: string } };
        errors?: Array<{ message?: string }>;
      };

      if (data.errors?.length || !data.data?.shop) {
        return {
          ok: false,
          status: ConnectionStatus.ERROR,
          mode,
          message:
            data.errors?.[0]?.message || 'Shopify Admin GraphQL API returned invalid shop data.',
        };
      }

      const rawId = data.data.shop.id ? String(data.data.shop.id) : '';
      const numericId = rawId.startsWith('gid://shopify/Shop/')
        ? rawId.replace('gid://shopify/Shop/', '')
        : rawId;

      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        externalSellerId: numericId || shopDomain,
        externalStoreName: data.data.shop.name || shopDomain,
        message: `Live Shopify store verified (${data.data.shop.name || shopDomain}).`,
      };
    } catch (err) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Unable to reach Shopify Admin API: ${err instanceof Error ? err.message : 'Network error'}`,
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
        errorCode: 'SHP_TOKEN_REVOKED',
        errorMessage: check.message,
        authError: check.status === ConnectionStatus.REAUTH_REQUIRED,
      };
    }

    if (mode === AccountEnvironmentMode.LIVE) {
      const shopDomain = ShopifyAdapter.normalizeAndValidateShopDomain(
        String(credentials.shopDomain || ''),
      );
      const apiVersion = process.env.SHOPIFY_API_VERSION || '2025-01';
      const accessToken = String(credentials.accessToken || '');

      const mutation = `
        mutation productCreate($input: ProductInput!) {
          productCreate(input: $input) {
            product { id onlineStoreUrl }
            userErrors { field message }
          }
        }
      `;
      const res = await fetch(`https://${shopDomain}/admin/api/${apiVersion}/graphql.json`, {
        method: 'POST',
        headers: {
          'X-Shopify-Access-Token': accessToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: mutation,
          variables: {
            input: {
              title: payload.title,
              descriptionHtml: payload.description,
              productType: payload.targetCategoryCode,
              vendor: String(payload.mappedFields.vendor || ''),
            },
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: {
          productCreate?: {
            product?: { id?: string; onlineStoreUrl?: string };
            userErrors?: Array<{ message: string }>;
          };
        };
      };

      const userErrors = json.data?.productCreate?.userErrors || [];
      if (!res.ok || userErrors.length > 0 || !json.data?.productCreate?.product) {
        return {
          status: userErrors.length > 0 ? ListingStatus.REJECTED : ListingStatus.FAILED,
          errorCode: `SHP_ERR_${res.status}`,
          errorMessage: userErrors.map((e) => e.message).join('; ') || 'Shopify GraphQL error',
          authError: res.status === 401 || res.status === 403,
          rawResponse: json as unknown as Record<string, unknown>,
        };
      }

      return {
        status: ListingStatus.PUBLISHED,
        externalListingId: json.data.productCreate.product.id,
        externalListingUrl: json.data.productCreate.product.onlineStoreUrl || undefined,
        rawResponse: json as unknown as Record<string, unknown>,
      };
    }

    const simulatedId = `gid://shopify/Product/SBX-${Date.now()}`;
    return {
      status: ListingStatus.PUBLISHED,
      externalListingId: simulatedId,
      externalListingUrl: `https://admin.shopify.com/products/${Date.now()}`,
      rawResponse: {
        mode: 'SANDBOX',
        graphqlProductId: simulatedId,
        variantsCreated: Math.max(1, payload.variants.length),
      },
    };
  }
}
