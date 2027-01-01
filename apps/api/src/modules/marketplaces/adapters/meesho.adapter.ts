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
} from '../marketplace-adapter.interface';
import {
  getCurrentMarketplaceEnvironmentMode,
  isValidConfiguredEnvValue,
} from '../marketplace-config.util';

const REQUIRED_ENV_VARS = [
  'MEESHO_PARTNER_ID',
  'MEESHO_CLIENT_ID',
  'MEESHO_CLIENT_SECRET',
  'MEESHO_API_BASE_URL',
];

export class MeeshoAdapter implements MarketplaceAdapter {
  readonly code = MarketplaceCode.MEESHO;

  getIntegrationCapabilities(): MarketplaceIntegrationCapabilities {
    const missingCredentials = REQUIRED_ENV_VARS.filter(
      (k) => !isValidConfiguredEnvValue(process.env[k]),
    );
    return {
      code: this.code,
      displayName: 'Meesho Supplier Panel',
      authFlowType: 'INTEGRATION_PENDING',
      oauthAvailable: false,
      integrationStatus: 'INTEGRATION_PENDING',
      environmentMode: getCurrentMarketplaceEnvironmentMode(),
      expectedCallbackPath: '',
      supportsTokenRefresh: false,
      requiresDeveloperApproval: true,
      approvalDetails:
        'Integration Pending: Meesho does not currently provide an open approved self-serve OAuth integration. Official Meesho Partner Onboarding approval is required.',
      liveConfigured: false,
      missingCredentials,
      configurationIssues: [
        'Official Meesho Partner Onboarding approval and partner API access required (no self-serve OAuth endpoint).',
      ],
      requiredEnvVars: REQUIRED_ENV_VARS,
    };
  }

  getOAuthAuthorizationUrl(): string | null {
    return null;
  }

  async verifyConnection(
    credentials: Record<string, unknown>,
    mode: AccountEnvironmentMode = AccountEnvironmentMode.SANDBOX,
  ): Promise<HealthVerificationResult> {
    if (mode === AccountEnvironmentMode.SANDBOX) {
      const token = String(credentials.partnerApiKey || credentials.accessToken || '');
      if (!token) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Meesho sandbox token missing.',
        };
      }
      if (token.toLowerCase().includes('expired') || token.toLowerCase().includes('revoked')) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: '[SANDBOX] Meesho sandbox API key expired or revoked.',
        };
      }
      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        message: '[SANDBOX] Meesho sandbox connection active (Partner onboarding required for live sync).',
      };
    }

    // LIVE MODE — NEVER SIMULATED
    const caps = this.getIntegrationCapabilities();
    if (!caps.liveConfigured) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Meesho Live Partner API is not configured (partner approval required). Missing: ${caps.missingCredentials.join(', ')}`,
      };
    }

    const partnerToken = String(credentials.partnerApiKey || credentials.accessToken || '');
    if (!partnerToken) {
      return {
        ok: false,
        status: ConnectionStatus.REAUTH_REQUIRED,
        mode,
        message: 'Supplier partner API token missing. Never enter account passwords; obtain a partner token.',
      };
    }

    const baseUrl = process.env.MEESHO_API_BASE_URL!.replace(/\/$/, '');
    try {
      const res = await fetch(`${baseUrl}/v1/supplier/profile`, {
        method: 'GET',
        headers: {
          'X-Partner-Id': process.env.MEESHO_PARTNER_ID!,
          'X-Client-Id': process.env.MEESHO_CLIENT_ID!,
          Authorization: `Bearer ${partnerToken}`,
          Accept: 'application/json',
        },
      });

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: ConnectionStatus.REAUTH_REQUIRED,
          mode,
          message: `Meesho Partner API rejected supplier token (HTTP ${res.status}).`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: ConnectionStatus.ERROR,
          mode,
          message: `Meesho Partner API verification failed (HTTP ${res.status}).`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        supplierId?: string;
        businessName?: string;
      };

      return {
        ok: true,
        status: ConnectionStatus.CONNECTED,
        mode,
        externalSellerId: data.supplierId,
        externalStoreName: data.businessName,
        message: `Live Meesho Partner API connection verified${data.businessName ? ` (${data.businessName})` : ''}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: ConnectionStatus.ERROR,
        mode,
        message: `Unable to reach Meesho Partner API: ${err instanceof Error ? err.message : 'Network error'}`,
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
        errorCode: 'MSH_AUTH_ERROR',
        errorMessage: check.message,
        authError: check.status === ConnectionStatus.REAUTH_REQUIRED,
      };
    }

    if (!payload.mappedFields.gst_percent) {
      return {
        status: ListingStatus.REJECTED,
        errorCode: 'MSH_MISSING_GST',
        errorMessage: 'Meesho Supplier catalog requires GST percentage.',
      };
    }

    if (mode === AccountEnvironmentMode.LIVE) {
      const baseUrl = process.env.MEESHO_API_BASE_URL!.replace(/\/$/, '');
      const partnerToken = String(credentials.partnerApiKey || credentials.accessToken || '');
      const res = await fetch(`${baseUrl}/v1/catalogs`, {
        method: 'POST',
        headers: {
          'X-Partner-Id': process.env.MEESHO_PARTNER_ID!,
          'X-Client-Id': process.env.MEESHO_CLIENT_ID!,
          Authorization: `Bearer ${partnerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sku: payload.sku,
          title: payload.title,
          price: payload.price,
          stock: payload.stockQuantity,
          ...payload.mappedFields,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          status: res.status === 400 ? ListingStatus.REJECTED : ListingStatus.FAILED,
          errorCode: `MSH_HTTP_${res.status}`,
          errorMessage: JSON.stringify(body),
          authError: res.status === 401 || res.status === 403,
          rawResponse: body,
        };
      }
      return {
        status: ListingStatus.PUBLISHED,
        externalListingId: String(body.catalogId || payload.sku),
        rawResponse: body,
      };
    }

    const simulatedId = `MSH-SBX-${payload.sku.replace(/[^A-Za-z0-9]/g, '').toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    return {
      status: ListingStatus.PUBLISHED,
      externalListingId: simulatedId,
      externalListingUrl: `https://supplier.meesho.com/catalogs/${encodeURIComponent(simulatedId)}`,
      rawResponse: {
        mode: 'SANDBOX',
        catalogId: simulatedId,
      },
    };
  }
}
