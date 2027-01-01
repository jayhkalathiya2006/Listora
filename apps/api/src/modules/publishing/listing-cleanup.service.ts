import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';

/**
 * STRICT PRD SECTION 7 INVARIANT:
 * This service intentionally does NOT import MarketplaceRegistryService or SellerAccountsService.
 * Cleanup applies ONLY to the platform's own temporary `listing_history_records` older than 72 hours.
 * It NEVER deletes or modifies live listings on Amazon, Flipkart, Meesho, Shopify, or any marketplace.
 */
@Injectable()
export class ListingCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ListingCleanupService.name);
  private intervalHandle: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    // Periodic cleanup every 30 minutes when server is running
    this.intervalHandle = setInterval(() => {
      this.purgeExpiredHistory().catch((err) =>
        this.logger.error(`72h history cleanup failed: ${String(err)}`),
      );
    }, 30 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  getRetentionHours(): number {
    return Number(this.configService.get<string>('LISTING_HISTORY_RETENTION_HOURS') || 72);
  }

  async purgeExpiredHistory(now = new Date()): Promise<{ deletedHistoryCount: number }> {
    const result = await this.prisma.listingHistoryRecord.deleteMany({
      where: {
        expiresAt: { lte: now },
      },
    });

    if (result.count > 0) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.SYSTEM,
          action: 'LISTING_HISTORY_72H_CLEANUP',
          resourceType: 'listing_history_record',
          metadata: {
            deletedHistoryCount: result.count,
            retentionHours: this.getRetentionHours(),
            marketplaceListingsUntouched: true,
          },
        },
      });
      this.logger.log(
        `Cleaned up ${result.count} platform listing history record(s) past ${this.getRetentionHours()}h retention (external marketplace listings untouched).`,
      );
    }

    return { deletedHistoryCount: result.count };
  }
}
