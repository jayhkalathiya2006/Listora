import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActorType,
  ConnectionStatus,
  ListingHistoryEventStatus,
  ListingStatus,
  MarketplaceCode,
  NotificationType,
  Prisma,
  PublishBatchStatus,
} from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { ValidationMappingService } from '../validation-mapping/validation-mapping.service';
import {
  ListListingsQueryDto,
  StartBulkPublishDto,
  UpsertProductMappingDto,
  ValidatePreviewDto,
} from './dto/publishing.dto';

@Injectable()
export class PublishingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly registry: MarketplaceRegistryService,
    private readonly validator: ValidationMappingService,
    private readonly configService: ConfigService,
  ) {}

  private getHistoryRetentionMs(): number {
    const hours = Number(
      this.configService.get<string>('LISTING_HISTORY_RETENTION_HOURS') || 72,
    );
    return hours * 60 * 60 * 1000;
  }

  async validateAndPreview(userId: string, dto: ValidatePreviewDto) {
    const [products, accounts] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: dto.productIds }, userId },
        include: {
          variants: true,
          images: true,
          marketplaceMappings: {
            include: { marketplace: { select: { code: true } } },
          },
        },
      }),
      this.prisma.sellerAccount.findMany({
        where: { id: { in: dto.sellerAccountIds }, userId },
        include: { marketplace: true },
      }),
    ]);

    if (products.length === 0) {
      throw new NotFoundException('No matching products found');
    }
    if (accounts.length === 0) {
      throw new NotFoundException('No matching seller accounts found');
    }

    const targets = [];
    for (const product of products) {
      for (const account of accounts) {
        const validation = this.validator.validateAndMapForMarketplace(
          product,
          account.marketplace.code,
        );

        const accountHealthy = account.connectionStatus === ConnectionStatus.CONNECTED;
        const issues = [...validation.issues];
        if (!accountHealthy) {
          issues.unshift({
            field: 'sellerAccount',
            severity: 'ERROR',
            message: `Seller account "${account.accountLabel}" is ${account.connectionStatus}. Reconnect before publishing.`,
          });
        }

        targets.push({
          productId: product.id,
          productTitle: product.title,
          sku: product.sku,
          price: Number(product.price),
          currency: product.currency,
          sellerAccountId: account.id,
          sellerAccountLabel: account.accountLabel,
          marketplaceCode: account.marketplace.code,
          marketplaceName: account.marketplace.displayName,
          accountHealthy,
          targetCategoryCode: validation.targetCategoryCode,
          mappedFields: validation.mappedFields,
          validationStatus: !accountHealthy ? 'INVALID' : validation.validationStatus,
          issues,
        });
      }
    }

    const validTargets = targets.filter((t) => t.validationStatus !== 'INVALID').length;
    return {
      totalTargets: targets.length,
      readyCount: validTargets,
      invalidCount: targets.length - validTargets,
      targets,
    };
  }

  async upsertMapping(userId: string, dto: UpsertProductMappingDto) {
    const [product, marketplace] = await Promise.all([
      this.prisma.product.findFirst({
        where: { id: dto.productId, userId },
        include: { variants: true, images: true },
      }),
      this.prisma.marketplace.findUnique({ where: { code: dto.marketplaceCode } }),
    ]);

    if (!product) throw new NotFoundException('Product not found');
    if (!marketplace) throw new NotFoundException('Marketplace not found');

    const validation = this.validator.validateAndMapForMarketplace(
      {
        ...product,
        marketplaceMappings: [
          {
            marketplace: { code: dto.marketplaceCode },
            targetCategoryCode: dto.targetCategoryCode,
            mappedFields: dto.mappedFields,
          },
        ],
      },
      dto.marketplaceCode,
    );

    return this.prisma.productMarketplaceMapping.upsert({
      where: {
        productId_marketplaceId: {
          productId: product.id,
          marketplaceId: marketplace.id,
        },
      },
      update: {
        targetCategoryCode: validation.targetCategoryCode,
        mappedFields: dto.mappedFields as Prisma.InputJsonValue,
        validationStatus: validation.validationStatus,
        validationErrors: validation.issues as unknown as Prisma.InputJsonValue,
      },
      create: {
        productId: product.id,
        marketplaceId: marketplace.id,
        targetCategoryCode: validation.targetCategoryCode,
        mappedFields: dto.mappedFields as Prisma.InputJsonValue,
        validationStatus: validation.validationStatus,
        validationErrors: validation.issues as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async startBulkPublish(userId: string, dto: StartBulkPublishDto) {
    const [products, accounts] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: dto.productIds }, userId },
        include: {
          variants: true,
          images: true,
          marketplaceMappings: { include: { marketplace: { select: { code: true } } } },
        },
      }),
      this.prisma.sellerAccount.findMany({
        where: { id: { in: dto.sellerAccountIds }, userId },
        include: { marketplace: true },
      }),
    ]);

    if (!products.length || !accounts.length) {
      throw new BadRequestException('Select at least one valid product and seller account');
    }

    const totalTargets = products.length * accounts.length;

    const batch = await this.prisma.publishBatch.create({
      data: {
        userId,
        totalTargets,
        pendingCount: totalTargets,
        status: PublishBatchStatus.PROCESSING,
      },
    });

    const recordIds: string[] = [];
    for (const product of products) {
      for (const account of accounts) {
        const rec = await this.prisma.listingRecord.create({
          data: {
            userId,
            batchId: batch.id,
            productId: product.id,
            sellerAccountId: account.id,
            marketplaceId: account.marketplaceId,
            status: ListingStatus.PENDING,
          },
          select: { id: true },
        });
        recordIds.push(rec.id);
      }
    }

    // Execute targets asynchronously (and return immediately with batch ID for live polling/WS tracking)
    const results = [];
    for (const recId of recordIds) {
      const processed = await this.executeSingleTarget(userId, recId);
      results.push(processed);
    }

    const finalBatch = await this.refreshBatchCounts(batch.id);

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'BULK_PUBLISH_EXECUTED',
        resourceType: 'publish_batch',
        resourceId: batch.id,
        metadata: {
          totalTargets: finalBatch.totalTargets,
          succeededCount: finalBatch.succeededCount,
          failedCount: finalBatch.failedCount,
          status: finalBatch.status,
        },
      },
    });

    return {
      batch: finalBatch,
      results,
    };
  }

  async executeSingleTarget(userId: string, listingRecordId: string, isRetry = false) {
    const record = await this.prisma.listingRecord.findFirst({
      where: { id: listingRecordId, userId },
      include: {
        product: {
          include: {
            variants: true,
            images: true,
            marketplaceMappings: { include: { marketplace: { select: { code: true } } } },
          },
        },
        sellerAccount: {
          include: { marketplace: true },
        },
      },
    });

    if (!record) {
      throw new NotFoundException('Listing record not found');
    }

    const account = record.sellerAccount;
    const product = record.product;
    const marketplaceCode = account.marketplace.code;
    const validation = this.validator.validateAndMapForMarketplace(product, marketplaceCode);

    let resultStatus: ListingStatus;
    let externalListingId: string | undefined;
    let externalListingUrl: string | undefined;
    let errorCode: string | undefined;
    let errorMessage: string | undefined;
    let rawResponse: Record<string, unknown> | undefined;

    if (account.connectionStatus !== ConnectionStatus.CONNECTED) {
      resultStatus = ListingStatus.FAILED;
      errorCode = 'ACCOUNT_NOT_CONNECTED';
      errorMessage = `Seller account "${account.accountLabel}" is ${account.connectionStatus}. Please reconnect.`;
    } else if (validation.validationStatus === 'INVALID') {
      resultStatus = ListingStatus.REJECTED;
      errorCode = 'VALIDATION_FAILED';
      errorMessage = validation.issues
        .filter((i) => i.severity === 'ERROR')
        .map((i) => i.message)
        .join(' ');
    } else {
      const credsJson = this.crypto.decryptSecret(
        account.encryptedCredentials,
        account.credentialsIv,
        account.credentialsTag,
      );
      const credentials = JSON.parse(credsJson) as Record<string, unknown>;
      const adapter = this.registry.getAdapter(marketplaceCode);

      const publishResult = await adapter.publishListing(
        credentials,
        {
          sku: product.sku,
          title: product.title,
          description: product.description,
          price: Number(product.price),
          currency: product.currency,
          stockQuantity: product.stockQuantity,
          targetCategoryCode: validation.targetCategoryCode,
          mappedFields: validation.mappedFields,
          variants: product.variants.map((v) => ({
            variantSku: v.variantSku,
            size: v.size,
            color: v.color,
            priceOverride: v.priceOverride !== null ? Number(v.priceOverride) : null,
            stockQuantity: v.stockQuantity,
          })),
          imageUrlsOrKeys: product.images.map((i) => i.storageKey),
        },
        account.environmentMode,
      );

      resultStatus = publishResult.status;
      externalListingId = publishResult.externalListingId;
      externalListingUrl = publishResult.externalListingUrl;
      errorCode = publishResult.errorCode;
      errorMessage = publishResult.errorMessage;
      rawResponse = publishResult.rawResponse;

      if (publishResult.authError) {
        await this.prisma.sellerAccount.update({
          where: { id: account.id },
          data: {
            connectionStatus: ConnectionStatus.REAUTH_REQUIRED,
            lastErrorMessage: errorMessage || 'Authorization expired',
          },
        });
        await this.prisma.notification.create({
          data: {
            userId,
            type: NotificationType.ACCOUNT_REAUTH,
            title: `Reconnect ${account.accountLabel}`,
            body: errorMessage || 'Marketplace authorization expired during publishing.',
            actionUrl: '/seller-accounts',
          },
        });
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.getHistoryRetentionMs());

    const updated = await this.prisma.listingRecord.update({
      where: { id: record.id },
      data: {
        status: resultStatus,
        externalListingId: externalListingId || record.externalListingId,
        externalListingUrl: externalListingUrl || record.externalListingUrl,
        errorCode: resultStatus === ListingStatus.PUBLISHED ? null : errorCode || null,
        errorMessage: resultStatus === ListingStatus.PUBLISHED ? null : errorMessage || null,
        publishedAt: resultStatus === ListingStatus.PUBLISHED ? now : record.publishedAt,
      },
      include: {
        product: { select: { id: true, title: true, sku: true } },
        sellerAccount: { select: { id: true, accountLabel: true } },
        marketplace: { select: { code: true, displayName: true } },
      },
    });

    const historyEvent = isRetry
      ? ListingHistoryEventStatus.RETRIED
      : resultStatus === ListingStatus.PUBLISHED
        ? ListingHistoryEventStatus.PUBLISHED
        : resultStatus === ListingStatus.REJECTED
          ? ListingHistoryEventStatus.REJECTED
          : ListingHistoryEventStatus.FAILED;

    // Separate temporary 72-hour platform history record (PRD Section 7)
    await this.prisma.listingHistoryRecord.create({
      data: {
        userId,
        listingRecordId: updated.id,
        marketplaceCode,
        sellerAccountLabel: account.accountLabel,
        productTitle: product.title,
        sku: product.sku,
        eventStatus: historyEvent,
        requestPayloadSnapshot: validation.mappedFields as Prisma.InputJsonValue,
        responseSnapshot: (rawResponse || null) as Prisma.InputJsonValue,
        errorDetails: errorMessage || null,
        publishedAt: now,
        expiresAt,
      },
    });

    await this.prisma.notification.create({
      data: {
        userId,
        type: NotificationType.LISTING_RESULT,
        title:
          resultStatus === ListingStatus.PUBLISHED
            ? `Listed "${product.title}" on ${account.accountLabel}`
            : `Listing Failed: "${product.title}" (${account.accountLabel})`,
        body:
          resultStatus === ListingStatus.PUBLISHED
            ? `External ID: ${externalListingId || 'Confirmed'}`
            : errorMessage || 'Review error details and retry.',
        actionUrl: '/listings',
      },
    });

    return updated;
  }

  private async refreshBatchCounts(batchId: string) {
    const records = await this.prisma.listingRecord.findMany({
      where: { batchId },
      select: { status: true },
    });

    const total = records.length;
    const succeeded = records.filter((r) => r.status === ListingStatus.PUBLISHED).length;
    const pending = records.filter((r) => r.status === ListingStatus.PENDING).length;
    const failed = records.filter(
      (r) => r.status === ListingStatus.FAILED || r.status === ListingStatus.REJECTED,
    ).length;

    let status: PublishBatchStatus = PublishBatchStatus.PROCESSING;
    if (pending === 0) {
      if (succeeded === total) status = PublishBatchStatus.COMPLETED;
      else if (succeeded > 0 && failed > 0) status = PublishBatchStatus.PARTIAL_SUCCESS;
      else status = PublishBatchStatus.FAILED;
    }

    return this.prisma.publishBatch.update({
      where: { id: batchId },
      data: {
        succeededCount: succeeded,
        failedCount: failed,
        pendingCount: pending,
        status,
        completedAt: pending === 0 ? new Date() : null,
      },
    });
  }

  async listListings(userId: string, query: ListListingsQueryDto) {
    const where: Prisma.ListingRecordWhereInput = { userId };
    if (query.status) where.status = query.status;
    if (query.sellerAccountId) where.sellerAccountId = query.sellerAccountId;
    if (query.marketplaceCode) {
      where.marketplace = { code: query.marketplaceCode };
    }

    return this.prisma.listingRecord.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: {
        product: { select: { id: true, title: true, sku: true, price: true, currency: true } },
        sellerAccount: { select: { id: true, accountLabel: true, connectionStatus: true } },
        marketplace: { select: { code: true, displayName: true } },
      },
    });
  }

  async retryListing(userId: string, listingId: string) {
    const existing = await this.prisma.listingRecord.findFirst({
      where: { id: listingId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Listing record not found');
    }
    if (existing.status === ListingStatus.PUBLISHED) {
      throw new BadRequestException('This listing is already published');
    }

    await this.prisma.listingRecord.update({
      where: { id: listingId },
      data: {
        status: ListingStatus.PENDING,
        retryCount: { increment: 1 },
      },
    });

    const result = await this.executeSingleTarget(userId, listingId, true);
    if (existing.batchId) {
      await this.refreshBatchCounts(existing.batchId);
    }
    return result;
  }

  async getListingHistory(userId: string) {
    return this.prisma.listingHistoryRecord.findMany({
      where: {
        userId,
        expiresAt: { gt: new Date() },
      },
      orderBy: { publishedAt: 'desc' },
      take: 100,
    });
  }
}
