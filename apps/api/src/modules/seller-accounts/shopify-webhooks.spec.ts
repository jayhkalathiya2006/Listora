import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConnectionStatus } from '@prisma/client';
import { createHmac } from 'node:crypto';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { ShopifyWebhooksService } from './shopify-webhooks.service';

describe('ShopifyWebhooksService (Compliance & Uninstall)', () => {
  const originalEnv = process.env;
  const crypto = new CryptoService({
    get: jest.fn(() => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  } as unknown as ConfigService);

  beforeEach(() => {
    process.env = { ...originalEnv, SHOPIFY_CLIENT_SECRET: 'shp-webhook-secret-xyz' };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const signBody = (raw: Buffer, secret = 'shp-webhook-secret-xyz') =>
    createHmac('sha256', secret).update(raw).digest('base64');

  it('rejects missing or invalid X-Shopify-Hmac-Sha256 signatures', async () => {
    const prisma = {} as PrismaService;
    const service = new ShopifyWebhooksService(prisma, crypto);
    const rawBody = Buffer.from(JSON.stringify({ shop_domain: 'acme.myshopify.com' }));

    await expect(
      service.handleAppUninstalledWebhook({
        rawBody,
        hmac: 'invalid-hmac',
        topic: 'app/uninstalled',
        shopDomain: 'acme.myshopify.com',
        webhookId: 'wh-1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('handles app/uninstalled idempotently and disconnects only matching store accounts', async () => {
    const seenWebhooks = new Set<string>();
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const auditCreate = jest.fn().mockImplementation(({ data }) => {
      seenWebhooks.add(data.resourceId);
      return Promise.resolve({ id: 'aud-1' });
    });

    const prisma = {
      auditLog: {
        findFirst: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(seenWebhooks.has(where.resourceId) ? { id: 'aud-1' } : null),
        ),
        create: auditCreate,
      },
      sellerAccount: {
        findMany: jest.fn().mockResolvedValue([{ id: 'sa-acme-1', userId: 'user-a' }]),
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new ShopifyWebhooksService(prisma, crypto);
    const rawBody = Buffer.from(JSON.stringify({ id: 123, domain: 'acme.myshopify.com' }));
    const hmac = signBody(rawBody);

    const first = await service.handleAppUninstalledWebhook({
      rawBody,
      hmac,
      topic: 'app/uninstalled',
      shopDomain: 'acme.myshopify.com',
      webhookId: 'wh-uninstall-1',
    });

    expect(first.ok).toBe(true);
    expect(first.duplicate).toBe(false);
    expect(first.disconnectedCount).toBe(1);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['sa-acme-1'] } },
        data: expect.objectContaining({
          connectionStatus: ConnectionStatus.DISCONNECTED,
          tokenExpiresAt: null,
        }),
      }),
    );

    // Duplicate delivery with same X-Shopify-Webhook-Id must be idempotent
    const second = await service.handleAppUninstalledWebhook({
      rawBody,
      hmac,
      topic: 'app/uninstalled',
      shopDomain: 'acme.myshopify.com',
      webhookId: 'wh-uninstall-1',
    });
    expect(second.duplicate).toBe(true);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('processes mandatory compliance webhooks (customers/data_request, customers/redact, shop/redact) with tenant isolation', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const auditCreate = jest.fn().mockResolvedValue({ id: 'aud-2' });

    const prisma = {
      auditLog: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: auditCreate,
      },
      sellerAccount: {
        findMany: jest.fn().mockResolvedValue([{ id: 'sa-shop-1', userId: 'user-b' }]),
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new ShopifyWebhooksService(prisma, crypto);

    for (const topic of ['customers/data_request', 'customers/redact'] as const) {
      const rawBody = Buffer.from(JSON.stringify({ shop_domain: 'beta.myshopify.com' }));
      const res = await service.handleComplianceWebhook({
        rawBody,
        hmac: signBody(rawBody),
        topic,
        shopDomain: 'beta.myshopify.com',
        webhookId: `wh-${topic}`,
      });
      expect(res.ok).toBe(true);
      expect(res.disconnectedCount).toBe(0);
    }

    const redactBody = Buffer.from(JSON.stringify({ shop_domain: 'beta.myshopify.com' }));
    const shopRedact = await service.handleComplianceWebhook({
      rawBody: redactBody,
      hmac: signBody(redactBody),
      topic: 'shop/redact',
      shopDomain: 'beta.myshopify.com',
      webhookId: 'wh-shop-redact',
    });
    expect(shopRedact.ok).toBe(true);
    expect(shopRedact.disconnectedCount).toBe(1);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });
});
