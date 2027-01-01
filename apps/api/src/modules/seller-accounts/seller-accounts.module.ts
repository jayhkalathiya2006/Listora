import { Module } from '@nestjs/common';
import { SellerAccountsController } from './seller-accounts.controller';
import { SellerAccountsService } from './seller-accounts.service';
import { ShopifyWebhooksController } from './shopify-webhooks.controller';
import { ShopifyWebhooksService } from './shopify-webhooks.service';

@Module({
  controllers: [SellerAccountsController, ShopifyWebhooksController],
  providers: [SellerAccountsService, ShopifyWebhooksService],
  exports: [SellerAccountsService, ShopifyWebhooksService],
})
export class SellerAccountsModule {}
