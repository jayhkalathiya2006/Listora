import { Module } from '@nestjs/common';
import { ListingCleanupService } from './listing-cleanup.service';
import { PublishingController } from './publishing.controller';
import { PublishingService } from './publishing.service';

@Module({
  controllers: [PublishingController],
  providers: [PublishingService, ListingCleanupService],
  exports: [PublishingService, ListingCleanupService],
})
export class PublishingModule {}
