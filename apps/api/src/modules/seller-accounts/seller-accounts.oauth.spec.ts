import {
  BadRequestException,
  ConflictException,
  INestApplication,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  AccountEnvironmentMode,
  ConnectionStatus,
  MarketplaceCode,
} from '@prisma/client';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { CryptoService } from '../../common/crypto/crypto.module';
import { UserJwtGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../common/prisma/prisma.module';
import { ShopifyAdapter } from '../marketplaces/adapters/shopify.adapter';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { SellerAccountsController } from './seller-accounts.controller';
import { SellerAccountsService } from './seller-accounts.service';

describe('Module 4 Real OAuth, Security & Tenant Isolation', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  const crypto = new CryptoService({
    get: jest.fn(() => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  } as unknown as ConfigService);

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('rejects starting Live OAuth when marketplace credentials are missing (never simulates live)', async () => {
    delete process.env.AMAZON_SP_APP_ID;
    delete process.env.AMAZON_LWA_CLIENT_ID;
    delete process.env.AMAZON_LWA_CLIENT_SECRET;

    const prisma = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    await expect(
      service.startOAuthFlow('u-1', MarketplaceCode.AMAZON, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('validates Shopify HMAC signature strictly and blocks tampered OAuth callbacks', async () => {
    process.env.SHOPIFY_CLIENT_ID = 'shp-client-1';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp-secret-xyz';
    process.env.SHOPIFY_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback';

    const adapter = new ShopifyAdapter();
    const baseQuery: Record<string, string> = {
      code: 'auth-code-123',
      shop: 'acme-store.myshopify.com',
      state: 'valid-state',
      timestamp: '1700000000',
    };
    const msg = Object.keys(baseQuery)
      .sort()
      .map((k) => `${k}=${baseQuery[k]}`)
      .join('&');
    const validHmac = createHmac('sha256', 'shp-secret-xyz').update(msg).digest('hex');

    expect(adapter.verifyCallbackSignature({ ...baseQuery, hmac: validHmac })).toBe(true);
    expect(
      adapter.verifyCallbackSignature({ ...baseQuery, shop: 'evil.myshopify.com', hmac: validHmac }),
    ).toBe(false);

    expect(() =>
      adapter.getOAuthAuthorizationUrl('st', { shopDomain: 'evil-domain.com' }),
    ).toThrow(BadRequestException);
  });

  it('rejects starting Amazon OAuth when LWA credentials are missing or Gujarati placeholders', async () => {
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.solution.3438d378-f89e-4bde-8155-db4b05936df7';
    process.env.AMAZON_LWA_CLIENT_ID = 'તમારો_CLIENT_IDENTIFIER';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'તમારો_CLIENT_SECRET';
    process.env.AMAZON_SP_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';

    const prisma = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const registry = new MarketplaceRegistryService(prisma);
    const caps = registry.getAdapter(MarketplaceCode.AMAZON).getIntegrationCapabilities();
    expect(caps.liveConfigured).toBe(false);
    expect(caps.missingCredentials).toEqual([
      'AMAZON_LWA_CLIENT_ID',
      'AMAZON_LWA_CLIENT_SECRET',
    ]);

    const service = new SellerAccountsService(prisma, crypto, registry);
    await expect(
      service.startOAuthFlow('u-1', MarketplaceCode.AMAZON, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('completes Amazon Sandbox OAuth (version=beta) against sandbox SP-API without exposing secrets or claiming live', async () => {
    process.env.MARKETPLACE_MODE = 'sandbox';
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.solution.3438d378-f89e-4bde-8155-db4b05936df7';
    process.env.AMAZON_LWA_CLIENT_ID = 'amzn1.application-oa2-client.sandbox123';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'amzn1.oa2-cs.v1.topsecretvalue';
    process.env.AMAZON_SP_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';
    process.env.AMAZON_SP_SANDBOX_ENDPOINT = 'https://sandbox.sellingpartnerapi-eu.amazon.com';

    const rawState = 'amz-sandbox-state-123';
    const stateHash = crypto.hashToken(rawState);

    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target === 'https://api.amazon.com/auth/o2/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'Atza|sandbox-access-xyz',
            refresh_token: 'Atzr|sandbox-refresh-xyz',
            expires_in: 3600,
          }),
        } as Response;
      }
      if (target === 'https://sandbox.sellingpartnerapi-eu.amazon.com/sellers/v1/marketplaceParticipations') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            payload: [{ marketplace: { id: 'A21TJRUUN4KGV', name: 'Amazon.in (Sandbox)' } }],
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const upsertAccount = jest.fn().mockImplementation(({ create, select }) => {
      expect(select.encryptedCredentials).toBeUndefined();
      expect(create.environmentMode).toBe(AccountEnvironmentMode.SANDBOX);
      expect(create.encryptedCredentials).not.toContain('Atza|sandbox-access-xyz');
      return Promise.resolve({
        id: 'sa-amz-sbx-1',
        accountLabel: create.accountLabel,
        externalSellerId: create.externalSellerId,
        environmentMode: create.environmentMode,
        connectionStatus: ConnectionStatus.CONNECTED,
        marketplace: { code: MarketplaceCode.AMAZON, displayName: 'Amazon Seller Central' },
      });
    });

    const prisma = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
      sellerAccount: { count: jest.fn().mockResolvedValue(0), upsert: upsertAccount },
      oAuthState: {
        create: jest.fn().mockResolvedValue({ id: 'ost-amz' }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'ost-amz',
          stateTokenHash: stateHash,
          userId: 'u-1',
          marketplaceCode: MarketplaceCode.AMAZON,
          accountLabel: 'Amazon Seller Central #1',
          shopDomain: null,
          reconnectAccountId: null,
          expiresAt: new Date(Date.now() + 300_000),
          usedAt: null,
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      marketplace: { findUnique: jest.fn().mockResolvedValue({ id: 'mp-amz' }) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    const started = await service.startOAuthFlow('u-1', MarketplaceCode.AMAZON, {});
    expect(started.authorizationUrl).toContain('version=beta');
    expect(started.authorizationUrl).toContain(
      encodeURIComponent('http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback'),
    );
    expect(started.authorizationUrl).not.toContain('topsecretvalue');

    const connected = await service.handleOAuthCallback(MarketplaceCode.AMAZON, {
      state: rawState,
      spapi_oauth_code: 'AN_SBX_CODE',
      selling_partner_id: 'A3SBXSELLER123',
    });

    expect(connected.environmentMode).toBe(AccountEnvironmentMode.SANDBOX);
    expect(connected.externalSellerId).toBe('A3SBXSELLER123');
    expect(JSON.stringify(connected)).not.toContain('Atza|sandbox-access-xyz');
    expect(JSON.stringify(connected)).not.toContain('topsecretvalue');
  });

  it('enforces single-use OAuth state anti-replay and completes real Shopify token exchange & verification', async () => {
    process.env.MARKETPLACE_MODE = 'live';
    process.env.SHOPIFY_CLIENT_ID = 'shp-client-1';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp-secret-xyz';
    process.env.SHOPIFY_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback';

    const rawState = 'state-token-secure-12345';
    const stateHash = crypto.hashToken(rawState);
    let usedAt: Date | null = null;

    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('/admin/oauth/access_token')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'shpat_live_real_token_999',
            scope: 'read_products,write_products,write_inventory',
          }),
        } as Response;
      }
      if (target.includes('/graphql.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              shop: {
                id: 'gid://shopify/Shop/888123',
                name: 'Acme Official Store',
                myshopifyDomain: 'acme.myshopify.com',
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const upsertAccount = jest.fn().mockImplementation(({ create, select }) => {
      expect(select.encryptedCredentials).toBeUndefined();
      expect(create.encryptedCredentials).not.toContain('shpat_live_real_token_999');
      expect(create.environmentMode).toBe(AccountEnvironmentMode.LIVE);
      return Promise.resolve({
        id: 'sa-live-1',
        accountLabel: create.accountLabel,
        externalSellerId: create.externalSellerId,
        externalStoreName: create.externalStoreName,
        environmentMode: create.environmentMode,
        connectionStatus: ConnectionStatus.CONNECTED,
        marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' },
      });
    });

    const prisma = {
      oAuthState: {
        findUnique: jest.fn().mockImplementation(() =>
          Promise.resolve({
            id: 'ost-1',
            stateTokenHash: stateHash,
            userId: 'u-1',
            marketplaceCode: MarketplaceCode.SHOPIFY,
            accountLabel: 'Shopify Storefront #1',
            shopDomain: 'acme.myshopify.com',
            reconnectAccountId: null,
            expiresAt: new Date(Date.now() + 300_000),
            usedAt,
          }),
        ),
        updateMany: jest.fn().mockImplementation(() => {
          if (usedAt) return Promise.resolve({ count: 0 });
          usedAt = new Date();
          return Promise.resolve({ count: 1 });
        }),
      },
      marketplace: { findUnique: jest.fn().mockResolvedValue({ id: 'mp-shp' }) },
      sellerAccount: { upsert: upsertAccount },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    const query: Record<string, string> = {
      code: 'shp-code-abc',
      shop: 'acme.myshopify.com',
      state: rawState,
      timestamp: '1700000000',
    };
    const msg = Object.keys(query)
      .sort()
      .map((k) => `${k}=${query[k]}`)
      .join('&');
    query.hmac = createHmac('sha256', 'shp-secret-xyz').update(msg).digest('hex');

    const connected = await service.handleOAuthCallback(MarketplaceCode.SHOPIFY, query);
    expect(connected.environmentMode).toBe(AccountEnvironmentMode.LIVE);
    expect(connected.externalSellerId).toBe('888123');
    expect(connected.connectionStatus).toBe(ConnectionStatus.CONNECTED);

    // Replaying the same OAuth state MUST fail
    await expect(service.handleOAuthCallback(MarketplaceCode.SHOPIFY, query)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('refreshes expired Amazon LWA token during verifyAccountHealth', async () => {
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.app.1';
    process.env.AMAZON_LWA_CLIENT_ID = 'amzn1.client.1';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'amzn-secret-1';
    process.env.AMAZON_SP_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';

    const expiredEncrypted = crypto.encryptSecret(
      JSON.stringify({
        accessToken: 'old-access-token',
        refreshToken: 'valid-refresh-token',
        tokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    );

    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target === 'https://api.amazon.com/auth/o2/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'brand-new-lwa-access-token',
            refresh_token: 'valid-refresh-token',
            expires_in: 3600,
          }),
        } as Response;
      }
      if (target.includes('/sellers/v1/marketplaceParticipations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            payload: [{ marketplace: { id: 'A21TJRUUN4KGV', name: 'Amazon.in' } }],
          }),
        } as Response;
      }
      return { ok: false, status: 500, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const updateAccount = jest.fn().mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'sa-amz-live',
        connectionStatus: data.connectionStatus,
        externalStoreName: data.externalStoreName,
      }),
    );

    const prisma = {
      sellerAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sa-amz-live',
          userId: 'u-1',
          accountLabel: 'Amazon IN Live',
          environmentMode: AccountEnvironmentMode.LIVE,
          encryptedCredentials: expiredEncrypted.ciphertext,
          credentialsIv: expiredEncrypted.iv,
          credentialsTag: expiredEncrypted.tag,
          marketplace: { code: MarketplaceCode.AMAZON, displayName: 'Amazon Seller Central' },
        }),
        update: updateAccount,
      },
      notification: { create: jest.fn() },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    const verified = await service.verifyAccountHealth('u-1', 'sa-amz-live');
    expect(verified.connectionStatus).toBe(ConnectionStatus.CONNECTED);
    expect(verified.externalStoreName).toBe('Amazon.in');
    expect(updateAccount.mock.calls[0][0].data.encryptedCredentials).not.toBe(
      expiredEncrypted.ciphertext,
    );
  });

  it('enforces strict tenant isolation so User B cannot verify, disconnect, or reconnect User A accounts', async () => {
    const prisma = {
      sellerAccount: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
    );

    await expect(service.verifyAccountHealth('user-b', 'user-a-account-id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.disconnectAccount('user-b', 'user-a-account-id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.reconnectAccount('user-b', 'user-a-account-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('handles HTTP controller One-Click OAuth start, Meesho Integration Pending rejection, and callback redirect', async () => {
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.app.1';
    process.env.AMAZON_LWA_CLIENT_ID = 'amzn1.client.1';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'amzn-secret-1';
    process.env.AMAZON_SP_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';
    process.env.WEB_APP_URL = 'http://localhost:3000';

    const prismaMock = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
      sellerAccount: { count: jest.fn().mockResolvedValue(0) },
      oAuthState: {
        create: jest.fn().mockResolvedValue({ id: 'ost-http-1' }),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const moduleRef = await Test.createTestingModule({
      controllers: [SellerAccountsController],
      providers: [
        SellerAccountsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: CryptoService, useValue: crypto },
        {
          provide: MarketplaceRegistryService,
          useValue: new MarketplaceRegistryService(prismaMock),
        },
      ],
    })
      .overrideGuard(UserJwtGuard)
      .useValue({
        canActivate: (ctx: { switchToHttp: () => { getRequest: () => { user?: unknown } } }) => {
          ctx.switchToHttp().getRequest().user = {
            id: 'u-http-1',
            email: 'seller@test.com',
            fullName: 'Seller',
            role: 'USER',
          };
          return true;
        },
      })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    await app.init();

    // One-click Amazon OAuth start (empty body)
    const startRes = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/AMAZON/start')
      .send({})
      .expect(201);

    expect(startRes.body.oauthConfigured).toBe(true);
    expect(startRes.body.authorizationUrl).toContain('sellercentral.amazon.in/apps/authorize/consent');

    // Meesho returns Integration Pending error cleanly
    const meeshoRes = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/MEESHO/start')
      .send({})
      .expect(400);

    expect(meeshoRes.body.code).toBe('INTEGRATION_PENDING');

    // Invalid state callback redirects cleanly with oauthStatus=error
    const cbRes = await request(app.getHttpServer())
      .get('/seller-accounts/oauth/AMAZON/callback?state=forged-state&spapi_oauth_code=abc')
      .expect(302);

    expect(cbRes.headers.location).toContain('http://localhost:3000/seller-accounts?oauthStatus=error');

    await app.close();
  });

  it('supports direct domainless Shopify OAuth start, callback approval, denial, duplicate prevention, and reconnection', async () => {
    process.env.MARKETPLACE_MODE = 'sandbox';
    process.env.SHOPIFY_CLIENT_ID = 'shp-direct-client-id';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp-direct-secret-xyz';
    process.env.SHOPIFY_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback';
    process.env.WEB_APP_URL = 'http://localhost:3000';

    const stateStore = new Map<string, {
      id: string;
      stateTokenHash: string;
      userId: string;
      marketplaceCode: MarketplaceCode;
      accountLabel: string;
      shopDomain: string | null;
      reconnectAccountId: string | null;
      expiresAt: Date;
      usedAt: Date | null;
    }>();

    let existingConnectedStore: {
      id: string;
      userId: string;
      accountLabel: string;
      externalStoreName: string | null;
      storeUrl: string | null;
      connectionStatus: ConnectionStatus;
    } | null = null;

    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target === 'https://merchant-shop.myshopify.com/admin/oauth/access_token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'shpat_direct_oauth_token_123',
            scope: 'read_products,write_products,write_inventory',
          }),
        } as Response;
      }
      if (target.includes('https://merchant-shop.myshopify.com/admin/api/') && target.endsWith('/graphql.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              shop: {
                id: 'gid://shopify/Shop/777456',
                name: 'Merchant Direct Boutique',
                myshopifyDomain: 'merchant-shop.myshopify.com',
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const prismaMock = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
      marketplace: { findUnique: jest.fn().mockResolvedValue({ id: 'mp-shp' }) },
      oAuthState: {
        create: jest.fn().mockImplementation(({ data }) => {
          const rec = { id: `ost-${stateStore.size + 1}`, ...data, usedAt: null };
          stateStore.set(data.stateTokenHash, rec);
          return Promise.resolve(rec);
        }),
        findUnique: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(stateStore.get(where.stateTokenHash) || null),
        ),
        updateMany: jest.fn().mockImplementation(({ where }) => {
          for (const rec of stateStore.values()) {
            if (rec.id === where.id && rec.usedAt === null) {
              rec.usedAt = new Date();
              return Promise.resolve({ count: 1 });
            }
          }
          return Promise.resolve({ count: 0 });
        }),
      },
      sellerAccount: {
        count: jest.fn().mockImplementation(() => Promise.resolve(existingConnectedStore ? 1 : 0)),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (!existingConnectedStore) return Promise.resolve(null);
          if (where.id && where.id !== existingConnectedStore.id) return Promise.resolve(null);
          if (where.userId && where.userId !== existingConnectedStore.userId) return Promise.resolve(null);
          if (where.connectionStatus?.not && existingConnectedStore.connectionStatus === where.connectionStatus.not) {
            return Promise.resolve(null);
          }
          return Promise.resolve({
            ...existingConnectedStore,
            marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' },
          });
        }),
        upsert: jest.fn().mockImplementation(({ create }) => {
          existingConnectedStore = {
            id: 'sa-shp-direct-1',
            userId: create.userId,
            accountLabel: create.accountLabel,
            externalStoreName: create.externalStoreName,
            storeUrl: create.storeUrl,
            connectionStatus: ConnectionStatus.CONNECTED,
          };
          return Promise.resolve({
            ...existingConnectedStore,
            externalSellerId: create.externalSellerId,
            environmentMode: create.environmentMode,
            marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' },
          });
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          expect(where.id).toBe('sa-shp-direct-1');
          existingConnectedStore = {
            ...existingConnectedStore!,
            accountLabel: data.accountLabel ?? existingConnectedStore!.accountLabel,
            externalStoreName: data.externalStoreName ?? existingConnectedStore!.externalStoreName,
            connectionStatus: data.connectionStatus ?? existingConnectedStore!.connectionStatus,
          };
          return Promise.resolve({
            ...existingConnectedStore,
            externalSellerId: data.externalSellerId || '777456',
            environmentMode: data.environmentMode || AccountEnvironmentMode.SANDBOX,
            marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' },
          });
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const moduleRef = await Test.createTestingModule({
      controllers: [SellerAccountsController],
      providers: [
        SellerAccountsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: CryptoService, useValue: crypto },
        {
          provide: MarketplaceRegistryService,
          useValue: new MarketplaceRegistryService(prismaMock),
        },
      ],
    })
      .overrideGuard(UserJwtGuard)
      .useValue({
        canActivate: (ctx: { switchToHttp: () => { getRequest: () => { user?: unknown } } }) => {
          ctx.switchToHttp().getRequest().user = {
            id: 'u-shp-1',
            email: 'merchant@test.com',
            fullName: 'Merchant',
            role: 'USER',
          };
          return true;
        },
      })
      .compile();

    const app: INestApplication = moduleRef.createNestApplication();
    await app.init();

    const signShopifyQuery = (params: Record<string, string>) => {
      const msg = Object.keys(params)
        .filter((k) => k !== 'hmac' && k !== 'signature')
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join('&');
      return createHmac('sha256', 'shp-direct-secret-xyz').update(msg).digest('hex');
    };

    // 1. Direct initiation WITHOUT shopDomain generates centralized admin.shopify.com URL
    const start1 = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/SHOPIFY/start')
      .send({})
      .expect(201);

    expect(start1.body.oauthConfigured).toBe(true);
    expect(start1.body.authorizationUrl).toContain('https://admin.shopify.com/admin/oauth/authorize?');
    expect(start1.body.authorizationUrl).not.toContain('shp-direct-secret-xyz');
    const state1 = new URL(start1.body.authorizationUrl).searchParams.get('state')!;

    // 2. Denied authorization redirects cleanly with error
    const denyRes = await request(app.getHttpServer())
      .get(`/seller-accounts/oauth/SHOPIFY/callback?state=${encodeURIComponent(state1)}&error=access_denied&error_description=Merchant+declined`)
      .expect(302);
    expect(denyRes.headers.location).toContain('oauthStatus=error');
    expect(denyRes.headers.location).toContain('Merchant+declined');

    // 3. Invalid HMAC callback is rejected
    const start2 = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/SHOPIFY/start')
      .send({})
      .expect(201);
    const state2 = new URL(start2.body.authorizationUrl).searchParams.get('state')!;
    const badHmacRes = await request(app.getHttpServer())
      .get(`/seller-accounts/oauth/SHOPIFY/callback?code=c2&shop=merchant-shop.myshopify.com&state=${encodeURIComponent(state2)}&hmac=${'0'.repeat(64)}`)
      .expect(302);
    expect(badHmacRes.headers.location).toContain('oauthStatus=error');

    // 4. Successful domainless callback connects store and passes storeName
    const start3 = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/SHOPIFY/start')
      .send({})
      .expect(201);
    const state3 = new URL(start3.body.authorizationUrl).searchParams.get('state')!;
    const okParams: Record<string, string> = {
      code: 'valid-auth-code',
      shop: 'merchant-shop.myshopify.com',
      state: state3,
      timestamp: '1700000100',
    };
    okParams.hmac = signShopifyQuery(okParams);

    const okRes = await request(app.getHttpServer())
      .get(`/seller-accounts/oauth/SHOPIFY/callback?${new URLSearchParams(okParams).toString()}`)
      .expect(302);
    expect(okRes.headers.location).toContain('oauthStatus=connected');
    expect(okRes.headers.location).toContain('marketplace=SHOPIFY');
    expect(okRes.headers.location).toContain('storeName=Merchant+Direct+Boutique');

    // 5. Duplicate new store connection is prevented with ConflictException / error redirect
    const start4 = await request(app.getHttpServer())
      .post('/seller-accounts/oauth/SHOPIFY/start')
      .send({})
      .expect(201);
    const state4 = new URL(start4.body.authorizationUrl).searchParams.get('state')!;
    const dupParams: Record<string, string> = {
      code: 'valid-auth-code-dup',
      shop: 'merchant-shop.myshopify.com',
      state: state4,
      timestamp: '1700000200',
    };
    dupParams.hmac = signShopifyQuery(dupParams);

    const dupRes = await request(app.getHttpServer())
      .get(`/seller-accounts/oauth/SHOPIFY/callback?${new URLSearchParams(dupParams).toString()}`)
      .expect(302);
    expect(dupRes.headers.location).toContain('oauthStatus=error');
    expect(dupRes.headers.location).toContain('already+connected');

    // 6. Reconnect updates existing account cleanly using its stored shop domain
    const serviceInstance = app.get(SellerAccountsService);
    const reconStart = await serviceInstance.reconnectAccount('u-shp-1', 'sa-shp-direct-1');
    expect(reconStart.authorizationUrl).toContain('https://merchant-shop.myshopify.com/admin/oauth/authorize?');
    const state5 = new URL(reconStart.authorizationUrl).searchParams.get('state')!;
    const reconParams: Record<string, string> = {
      code: 'valid-recon-code',
      shop: 'merchant-shop.myshopify.com',
      state: state5,
      timestamp: '1700000300',
    };
    reconParams.hmac = signShopifyQuery(reconParams);

    const reconRes = await serviceInstance.handleOAuthCallback(MarketplaceCode.SHOPIFY, reconParams);
    expect(reconRes.connectionStatus).toBe(ConnectionStatus.CONNECTED);

    await app.close();
  });

  it('isolates multiple users connecting different Shopify stores and blocks cross-user access', async () => {
    process.env.MARKETPLACE_MODE = 'sandbox';
    process.env.SHOPIFY_CLIENT_ID = 'shp-multi-client';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp-multi-secret';
    process.env.SHOPIFY_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback';

    const stateMap = new Map<string, any>();
    const accounts = new Map<string, any>();

    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('alpha-store.myshopify.com/admin/oauth/access_token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'shpat_alpha', scope: 'read_products' }) } as Response;
      }
      if (target.includes('alpha-store.myshopify.com/admin/api/')) {
        return { ok: true, status: 200, json: async () => ({ data: { shop: { id: 'gid://shopify/Shop/101', name: 'Alpha Store', myshopifyDomain: 'alpha-store.myshopify.com' } } }) } as Response;
      }
      if (target.includes('beta-store.myshopify.com/admin/oauth/access_token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'shpat_beta', scope: 'read_products' }) } as Response;
      }
      if (target.includes('beta-store.myshopify.com/admin/api/')) {
        return { ok: true, status: 200, json: async () => ({ data: { shop: { id: 'gid://shopify/Shop/202', name: 'Beta Store', myshopifyDomain: 'beta-store.myshopify.com' } } }) } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const prisma = {
      userSubscription: { findFirst: jest.fn().mockResolvedValue(null) },
      marketplace: { findUnique: jest.fn().mockResolvedValue({ id: 'mp-shp' }) },
      oAuthState: {
        create: jest.fn().mockImplementation(({ data }) => {
          const rec = { id: `st-${stateMap.size + 1}`, ...data, usedAt: null };
          stateMap.set(data.stateTokenHash, rec);
          return Promise.resolve(rec);
        }),
        findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(stateMap.get(where.stateTokenHash) || null)),
        updateMany: jest.fn().mockImplementation(({ where }) => {
          for (const rec of stateMap.values()) {
            if (rec.id === where.id && rec.usedAt === null) {
              rec.usedAt = new Date();
              return Promise.resolve({ count: 1 });
            }
          }
          return Promise.resolve({ count: 0 });
        }),
      },
      sellerAccount: {
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          for (const acc of accounts.values()) {
            if (where.id && acc.id !== where.id) continue;
            if (where.userId && acc.userId !== where.userId) continue;
            if (where.externalSellerId && acc.externalSellerId !== where.externalSellerId) continue;
            return Promise.resolve(acc);
          }
          return Promise.resolve(null);
        }),
        upsert: jest.fn().mockImplementation(({ create }) => {
          const id = `sa-${accounts.size + 1}`;
          const rec = { id, ...create, marketplace: { code: MarketplaceCode.SHOPIFY, displayName: 'Shopify Storefront' } };
          accounts.set(id, rec);
          return Promise.resolve(rec);
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SellerAccountsService(prisma, crypto, new MarketplaceRegistryService(prisma));

    const sign = (q: Record<string, string>) => {
      const msg = Object.keys(q).sort().map((k) => `${k}=${q[k]}`).join('&');
      return createHmac('sha256', 'shp-multi-secret').update(msg).digest('hex');
    };

    const sA = await service.startOAuthFlow('user-a', MarketplaceCode.SHOPIFY, { shopDomain: 'alpha-store.myshopify.com' });
    const sB = await service.startOAuthFlow('user-b', MarketplaceCode.SHOPIFY, { shopDomain: 'beta-store.myshopify.com' });
    expect(sA.authorizationUrl).toContain('https://alpha-store.myshopify.com/admin/oauth/authorize');
    expect(sB.authorizationUrl).toContain('https://beta-store.myshopify.com/admin/oauth/authorize');

    const qA: Record<string, string> = { code: 'ca', shop: 'alpha-store.myshopify.com', state: new URL(sA.authorizationUrl).searchParams.get('state')! };
    qA.hmac = sign(qA);
    const qB: Record<string, string> = { code: 'cb', shop: 'beta-store.myshopify.com', state: new URL(sB.authorizationUrl).searchParams.get('state')! };
    qB.hmac = sign(qB);

    const accA = await service.handleOAuthCallback(MarketplaceCode.SHOPIFY, qA);
    const accB = await service.handleOAuthCallback(MarketplaceCode.SHOPIFY, qB);
    expect(accA.externalStoreName).toBe('Alpha Store');
    expect(accB.externalStoreName).toBe('Beta Store');

    // Cross-user credential / health / disconnect access blocked
    await expect(service.getDecryptedCredentialsForUser('user-b', accA.id)).rejects.toThrow(NotFoundException);
    await expect(service.verifyAccountHealth('user-a', accB.id)).rejects.toThrow(NotFoundException);
    await expect(service.disconnectAccount('user-a', accB.id)).rejects.toThrow(NotFoundException);
  });
});
