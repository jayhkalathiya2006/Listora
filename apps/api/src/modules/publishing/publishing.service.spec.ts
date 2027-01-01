import { ConfigService } from '@nestjs/config';
import {
  ConnectionStatus,
  ListingStatus,
  MappingValidationStatus,
  MarketplaceCode,
  PublishBatchStatus,
} from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { ValidationMappingService } from '../validation-mapping/validation-mapping.service';
import { ListingCleanupService } from './listing-cleanup.service';
import { PublishingService } from './publishing.service';

describe('Module 7: Smart Validation, Bulk Publishing & 72h Cleanup', () => {
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'LISTING_HISTORY_RETENTION_HOURS') return '72';
      if (key === 'CREDENTIALS_ENCRYPTION_KEY') {
        return '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      }
      return undefined;
    }),
  } as unknown as ConfigService;

  const crypto = new CryptoService(config);
  const validator = new ValidationMappingService();

  it('identifies missing marketplace fields before publishing and validates once fixed', () => {
    const incomplete = validator.validateAndMapForMarketplace(
      {
        id: 'p-1',
        title: 'Cotton Shirt',
        description: 'Shirt',
        sku: 'SH-1',
        category: 'APPAREL',
        price: 999,
        currency: 'INR',
        stockQuantity: 10,
        attributes: {},
      },
      MarketplaceCode.FLIPKART,
    );

    expect(incomplete.validationStatus).toBe(MappingValidationStatus.INVALID);
    expect(incomplete.issues.some((i) => i.field === 'hsn_code')).toBe(true);

    const fixed = validator.validateAndMapForMarketplace(
      {
        id: 'p-1',
        title: 'Cotton Shirt',
        description: 'Shirt',
        sku: 'SH-1',
        category: 'APPAREL',
        price: 999,
        currency: 'INR',
        stockQuantity: 10,
        attributes: {
          brand: 'UrbanWeave',
          hsn_code: '62052000',
          gst_percent: '12',
          ideal_for: 'Men',
        },
        images: [{ id: 'img-1', storageKey: 'p.jpg' }],
      },
      MarketplaceCode.FLIPKART,
    );

    expect(fixed.validationStatus).toBe(MappingValidationStatus.VALID);
    expect(fixed.issues).toHaveLength(0);
  });

  it('tracks partial success and failure separately during multi-account publishing', async () => {
    const origEnv = process.env;
    const origFetch = global.fetch;
    process.env = {
      ...origEnv,
      MARKETPLACE_MODE: 'sandbox',
      AMAZON_SP_APP_ID: 'amzn1.sp.app.test',
      AMAZON_LWA_CLIENT_ID: 'amzn1.client.test',
      AMAZON_LWA_CLIENT_SECRET: 'amzn-secret-test',
      AMAZON_SP_REDIRECT_URI: 'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback',
    };
    global.fetch = jest.fn(async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('/sellers/v1/marketplaceParticipations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ payload: [{ marketplace: { name: 'Amazon.in (Sandbox)' } }] }),
        } as Response;
      }
      if (target.includes('/listings/2021-08-01/items/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ submissionId: 'AMZ-SUB-1', status: 'ACCEPTED' }),
        } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }) as typeof fetch;

    const validCreds = crypto.encryptSecret(
      JSON.stringify({
        accessToken: 'good-token',
        sellingPartnerId: 'A3TESTSELLER',
        tokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    );
    const product = {
      id: 'p-1',
      title: 'Cotton Shirt',
      description: 'Desc',
      sku: 'SH-1',
      category: 'APPAREL',
      price: 999,
      currency: 'INR',
      stockQuantity: 10,
      attributes: {
        brand: 'UrbanWeave',
        gtin: '890123',
        country_of_origin: 'India',
      },
      variants: [],
      images: [{ id: 'img-1', storageKey: 'p.jpg' }],
      marketplaceMappings: [],
    };

    const accounts = [
      {
        id: 'sa-1',
        accountLabel: 'Amazon Store 1',
        connectionStatus: ConnectionStatus.CONNECTED,
        marketplaceId: 'mp-amz',
        marketplace: { code: MarketplaceCode.AMAZON, displayName: 'Amazon' },
        encryptedCredentials: validCreds.ciphertext,
        credentialsIv: validCreds.iv,
        credentialsTag: validCreds.tag,
      },
      {
        id: 'sa-2',
        accountLabel: 'Flipkart Store 1 (Missing HSN)',
        connectionStatus: ConnectionStatus.CONNECTED,
        marketplaceId: 'mp-flk',
        marketplace: { code: MarketplaceCode.FLIPKART, displayName: 'Flipkart' },
        encryptedCredentials: validCreds.ciphertext,
        credentialsIv: validCreds.iv,
        credentialsTag: validCreds.tag,
      },
    ];

    const storedRecords = new Map<string, { id: string; status: ListingStatus; sellerAccountId: string }>();
    let seq = 0;

    const prisma = {
      product: { findMany: jest.fn().mockResolvedValue([product]) },
      sellerAccount: { findMany: jest.fn().mockResolvedValue(accounts) },
      publishBatch: {
        create: jest.fn().mockResolvedValue({ id: 'batch-1', totalTargets: 2 }),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'batch-1', totalTargets: 2, ...data })),
      },
      listingRecord: {
        create: jest.fn().mockImplementation(({ data }) => {
          const id = `lr-${++seq}`;
          storedRecords.set(id, { id, status: ListingStatus.PENDING, sellerAccountId: data.sellerAccountId });
          return Promise.resolve({ id });
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          const r = storedRecords.get(where.id)!;
          const acc = accounts.find((a) => a.id === r.sellerAccountId)!;
          return Promise.resolve({
            id: r.id,
            batchId: 'batch-1',
            product,
            sellerAccount: acc,
          });
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const r = storedRecords.get(where.id)!;
          r.status = data.status;
          return Promise.resolve({ ...r, ...data });
        }),
        findMany: jest.fn().mockImplementation(() => Promise.resolve(Array.from(storedRecords.values()))),
      },
      listingHistoryRecord: { create: jest.fn().mockResolvedValue({}) },
      notification: { create: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new PublishingService(
      prisma,
      crypto,
      new MarketplaceRegistryService(prisma),
      validator,
      config,
    );

    try {
      const outcome = await service.startBulkPublish('u-1', {
        productIds: ['p-1'],
        sellerAccountIds: ['sa-1', 'sa-2'],
      });

      expect(outcome.batch.status).toBe(PublishBatchStatus.PARTIAL_SUCCESS);
      expect(outcome.batch.succeededCount).toBe(1);
      expect(outcome.batch.failedCount).toBe(1);
    } finally {
      process.env = origEnv;
      global.fetch = origFetch;
    }
  });

  it('72-hour cleanup purges ONLY expired platform listing history without touching external marketplaces', async () => {
    const deleteHistory = jest.fn().mockResolvedValue({ count: 4 });
    const createAudit = jest.fn().mockResolvedValue({});

    const prisma = {
      listingHistoryRecord: { deleteMany: deleteHistory },
      auditLog: { create: createAudit },
    } as unknown as PrismaService;

    const cleanupService = new ListingCleanupService(prisma, config);
    const now = new Date('2026-12-30T12:00:00Z');
    const result = await cleanupService.purgeExpiredHistory(now);

    expect(result.deletedHistoryCount).toBe(4);
    expect(deleteHistory).toHaveBeenCalledWith({
      where: { expiresAt: { lte: now } },
    });
    expect(createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'LISTING_HISTORY_72H_CLEANUP',
          metadata: expect.objectContaining({ marketplaceListingsUntouched: true }),
        }),
      }),
    );
  });
});
