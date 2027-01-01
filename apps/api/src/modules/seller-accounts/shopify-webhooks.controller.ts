import { Controller, Headers, HttpCode, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { ShopifyWebhooksService } from './shopify-webhooks.service';

@ApiTags('Shopify Webhooks')
@Controller('webhooks/shopify')
export class ShopifyWebhooksController {
  constructor(private readonly webhooksService: ShopifyWebhooksService) {}

  @Post('compliance')
  @HttpCode(200)
  handleCompliance(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-shopify-hmac-sha256') hmac?: string,
    @Headers('x-shopify-topic') topic?: string,
    @Headers('x-shopify-shop-domain') shopDomain?: string,
    @Headers('x-shopify-webhook-id') webhookId?: string,
  ) {
    return this.webhooksService.handleComplianceWebhook({
      rawBody: req.rawBody,
      hmac,
      topic,
      shopDomain,
      webhookId,
    });
  }

  @Post('app-uninstalled')
  @HttpCode(200)
  handleAppUninstalled(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-shopify-hmac-sha256') hmac?: string,
    @Headers('x-shopify-topic') topic?: string,
    @Headers('x-shopify-shop-domain') shopDomain?: string,
    @Headers('x-shopify-webhook-id') webhookId?: string,
  ) {
    return this.webhooksService.handleAppUninstalledWebhook({
      rawBody: req.rawBody,
      hmac,
      topic,
      shopDomain,
      webhookId,
    });
  }
}
