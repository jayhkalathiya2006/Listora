import { Module } from '@nestjs/common';
import { AdminPlansController } from './admin-plans.controller';
import { InvoicePdfService } from './invoice-pdf.service';
import { PlanExpiryService } from './plan-expiry.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  controllers: [SubscriptionsController, AdminPlansController],
  providers: [SubscriptionsService, InvoicePdfService, PlanExpiryService],
  exports: [SubscriptionsService, PlanExpiryService],
})
export class SubscriptionsModule {}
