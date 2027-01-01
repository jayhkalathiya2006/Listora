import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccountEnvironmentMode,
  ConnectionStatus,
  MarketplaceCode,
} from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { SellerAccountsService } from './seller-accounts.service';

describe('SellerAccountsService (Option A: One-Click OAuth & Health)', () => {
  const originalEnv = process.env;
  const crypto = new CryptoService({
    get: jest.fn(() => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  } as unknown as ConfigService);

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('reports Integration Pending for Meesho and blocks OAuth initiation cleanly', async () => {
    const prisma = {} as PrismaService;
    const registry = new MarketplaceRegistryService(prisma);
    const caps = registry.getAdapter(MarketplaceCode.MEESHO).getIntegrationCapabilities();

    expect(caps.integrationStatus).toBe('INTEGRATION_PENDING');
    expect(caps.oauthAvailable).toBe(false);

    const service = new SellerAccountsService(prisma, crypto, registry);
    await expect(
      service.startOAuthFlow('u-1', MarketplaceCode.MEESHO, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('starts one-click OAuth without requiring manual label and auto-generates accountLabel', async () => {
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.app.1';
    process.env.AMAZON_LWA_CLIENT_ID = 'amzn1.client.1';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'amzn-secret-1';
    process.env.AMAZON_SP_REDIRECT_URI = 'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';

    const createState = jest.fn().mockResolvedValue({ id: 'ost-1' });
    const prisma = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
      sellerAccount: { count: jest.fn().mockResolvedValue(1) },
      oAuthState: { create: createState },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    const res = await service.startOAuthFlow('u-1', MarketplaceCode.AMAZON, {});
    expect(res.oauthConfigured).toBe(true);
    expect(res.authorizationUrl).toContain('sellercentral.amazon.in/apps/authorize/consent');
    expect(createState).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accountLabel: 'Amazon Seller Central #2',
          userId: 'u-1',
        }),
      }),
    );
  });

  it('clears encrypted credentials on disconnect and requires OAuth reconnect afterward', async () => {
    const updateAccount = jest.fn().mockResolvedValue({
      id: 'sa-1',
      connectionStatus: ConnectionStatus.DISCONNECTED,
    });
    const prisma = {
      sellerAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sa-1',
          userId: 'u-1',
          accountLabel: 'Amazon Store 1',
          connectionStatus: ConnectionStatus.DISCONNECTED,
        }),
        update: updateAccount,
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    const disc = await service.disconnectAccount('u-1', 'sa-1');
    expect(disc.connectionStatus).toBe(ConnectionStatus.DISCONNECTED);
    expect(updateAccount.mock.calls[0][0].data.tokenExpiresAt).toBeNull();

    await expect(service.verifyAccountHealth('u-1', 'sa-1')).rejects.toThrow(BadRequestException);
  });

  it('triggers ACCOUNT_REAUTH notification when live API rejects authorization', async () => {
    process.env.SHOPIFY_CLIENT_ID = 'shp-1';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp-sec';
    process.env.SHOPIFY_REDIRECT_URI = 'http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback';

    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: false, status: 401 }) as Response) as typeof fetch;

    try {
      const encrypted = crypto.encryptSecret(
        JSON.stringify({ accessToken: 'revoked-token', shopDomain: 'acme.myshopify.com' }),
      );
      const notificationCreate = jest.fn().mockResolvedValue({});

      const prisma = {
        sellerAccount: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'sa-shp-1',
            userId: 'u-1',
            accountLabel: 'Acme Shopify',
            environmentMode: AccountEnvironmentMode.LIVE,
            encryptedCredentials: encrypted.ciphertext,
            credentialsIv: encrypted.iv,
            credentialsTag: encrypted.tag,
            marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' },
          }),
          update: jest.fn().mockResolvedValue({
            id: 'sa-shp-1',
            connectionStatus: ConnectionStatus.REAUTH_REQUIRED,
          }),
        },
        notification: { create: notificationCreate },
      } as unknown as PrismaService;

      const service = new SellerAccountsService(
        prisma,
        crypto,
        new MarketplaceRegistryService(prisma),
      );

      const res = await service.verifyAccountHealth('u-1', 'sa-shp-1');
      expect(res.connectionStatus).toBe(ConnectionStatus.REAUTH_REQUIRED);
      expect(notificationCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'ACCOUNT_REAUTH', userId: 'u-1' }),
        }),
      );
    } finally {
      global.fetch = origFetch;
    }
  });
});
