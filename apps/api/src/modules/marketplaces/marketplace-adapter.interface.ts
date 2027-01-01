import {
  AccountEnvironmentMode,
  ConnectionStatus,
  ListingStatus,
  MarketplaceCode,
} from '@prisma/client';

export interface MarketplacePublishPayload {
  sku: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  stockQuantity: number;
  targetCategoryCode: string;
  mappedFields: Record<string, unknown>;
  variants: Array<{
    variantSku: string;
    size?: string | null;
    color?: string | null;
    priceOverride?: number | null;
    stockQuantity: number;
  }>;
  imageUrlsOrKeys: string[];
}

export interface MarketplacePublishResult {
  status: ListingStatus;
  externalListingId?: string;
  externalListingUrl?: string;
  errorCode?: string;
  errorMessage?: string;
  rawResponse?: Record<string, unknown>;
  authError?: boolean;
}

export interface MarketplaceIntegrationCapabilities {
  code: MarketplaceCode;
  displayName: string;
  authFlowType: 'OAUTH_2' | 'INTEGRATION_PENDING';
  oauthAvailable: boolean;
  integrationStatus: 'READY' | 'CONFIGURATION_REQUIRED' | 'INTEGRATION_PENDING';
  environmentMode: AccountEnvironmentMode;
  expectedCallbackPath: string;
  supportsTokenRefresh: boolean;
  requiresDeveloperApproval: boolean;
  approvalDetails: string;
  liveConfigured: boolean;
  missingCredentials: string[];
  configurationIssues: string[];
  requiredEnvVars: string[];
}

export interface OAuthExchangeParams {
  code: string;
  shopDomain?: string;
  query?: Record<string, string>;
}

export interface OAuthTokenResult {
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date | null;
  grantedScopes?: string;
  externalSellerId?: string;
  externalStoreName?: string;
  storeUrl?: string;
  rawCredentials: Record<string, unknown>;
}

export interface HealthVerificationResult {
  ok: boolean;
  status: ConnectionStatus;
  mode: AccountEnvironmentMode;
  message: string;
  externalSellerId?: string;
  externalStoreName?: string;
  refreshedCredentials?: Record<string, unknown>;
  tokenExpiresAt?: Date | null;
}

export interface MarketplaceAdapter {
  readonly code: MarketplaceCode;
  getIntegrationCapabilities(): MarketplaceIntegrationCapabilities;
  getOAuthAuthorizationUrl(state: string, extra?: { shopDomain?: string }): string | null;
  verifyCallbackSignature?(query: Record<string, string>): boolean;
  exchangeAuthorizationCode?(params: OAuthExchangeParams): Promise<OAuthTokenResult>;
  refreshCredentials?(credentials: Record<string, unknown>): Promise<OAuthTokenResult | null>;
  verifyConnection(
    credentials: Record<string, unknown>,
    mode?: AccountEnvironmentMode,
  ): Promise<HealthVerificationResult>;
  publishListing(
    credentials: Record<string, unknown>,
    payload: MarketplacePublishPayload,
    mode?: AccountEnvironmentMode,
  ): Promise<MarketplacePublishResult>;
}
