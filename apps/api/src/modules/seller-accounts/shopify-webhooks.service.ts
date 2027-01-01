import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ActorType, ConnectionStatus, MarketplaceCode } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { ShopifyAdapter } from '../marketplaces/adapters/shopify.adapter';

const COMPLIANCE_TOPICS = new Set([
  'customers/data_request',
  'customers/redact',
  'shop/redact',
]);

@Injectable()
export class ShopifyWebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  verifyWebhookHmac(rawBody: Buffer | undefined, hmacHeader?: string): boolean {
    const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
    if (!secret || !rawBody || !hmacHeader) {
      return false;
    }

    const computed = createHmac('sha256', secret).update(rawBody).digest('base64');
    const providedBuf = Buffer.from(hmacHeader.trim(), 'utf8');
    const computedBuf = Buffer.from(computed, 'utf8');

    if (providedBuf.length === 0 || providedBuf.length !== computedBuf.length) {
      return false;
    }
    return timingSafeEqual(providedBuf, computedBuf);
  }

  private async checkAndClaimIdempotency(webhookId?: string): Promise<boolean> {
    if (!webhookId?.trim()) return false;
    const existing = await this.prisma.auditLog.findFirst({
      where: {
        resourceType: 'shopify_webhook',
        resourceId: webhookId.trim(),
      },
      select: { id: true },
    });
    return Boolean(existing);
  }

  private async disconnectStoreAccounts(shopDomain: string, reason: string) {
    const normalizedUrl = `https://${shopDomain}`;
    const accounts = await this.prisma.sellerAccount.findMany({
      where: {
        marketplace: { code: MarketplaceCode.SHOPIFY },
        storeUrl: normalizedUrl,
        connectionStatus: { not: ConnectionStatus.DISCONNECTED },
      },
      select: { id: true, userId: true },
    });

    if (!accounts.length) return 0;

    const cleared = this.crypto.encryptSecret(JSON.stringify({}));
    await this.prisma.sellerAccount.updateMany({
      where: {
        id: { in: accounts.map((a) => a.id) },
      },
      data: {
        connectionStatus: ConnectionStatus.DISCONNECTED,
        disconnectedAt: new Date(),
        lastErrorMessage: reason,
        tokenExpiresAt: null,
        encryptedCredentials: cleared.ciphertext,
        credentialsIv: cleared.iv,
        credentialsTag: cleared.tag,
      },
    });

    return accounts.length;
  }

  async handleComplianceWebhook(params: {
    rawBody?: Buffer;
    hmac?: string;
    topic?: string;
    shopDomain?: string;
    webhookId?: string;
  }) {
    if (!this.verifyWebhookHmac(params.rawBody, params.hmac)) {
      throw new UnauthorizedException('Invalid Shopify webhook HMAC signature');
    }

    const topic = params.topic?.trim().toLowerCase() || '';
    if (!COMPLIANCE_TOPICS.has(topic)) {
      throw new BadRequestException(`Unsupported Shopify compliance topic: ${topic}`);
    }

    const shop = ShopifyAdapter.normalizeAndValidateShopDomain(params.shopDomain);

    if (await this.checkAndClaimIdempotency(params.webhookId)) {
      return { ok: true, duplicate: true, topic, shop };
    }

    let disconnectedCount = 0;
    if (topic === 'shop/redact') {
      disconnectedCount = await this.disconnectStoreAccounts(
        shop,
        'Disconnected via Shopify shop/redact compliance request',
      );
    }

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SYSTEM,
        action: `SHOPIFY_COMPLIANCE_${topic.replace('/', '_').toUpperCase()}`,
        resourceType: 'shopify_webhook',
        resourceId: params.webhookId?.trim() || `${topic}:${shop}:${Date.now()}`,
        metadata: {
          topic,
          shopDomain: shop,
          disconnectedCount,
        },
      },
    });

    return { ok: true, duplicate: false, topic, shop, disconnectedCount };
  }

  async handleAppUninstalledWebhook(params: {
    rawBody?: Buffer;
    hmac?: string;
    topic?: string;
    shopDomain?: string;
    webhookId?: string;
  }) {
    if (!this.verifyWebhookHmac(params.rawBody, params.hmac)) {
      throw new UnauthorizedException('Invalid Shopify webhook HMAC signature');
    }

    const topic = params.topic?.trim().toLowerCase() || '';
    if (topic !== 'app/uninstalled') {
      throw new BadRequestException(`Expected app/uninstalled topic, got: ${topic}`);
    }

    const shop = ShopifyAdapter.normalizeAndValidateShopDomain(params.shopDomain);

    if (await this.checkAndClaimIdempotency(params.webhookId)) {
      return { ok: true, duplicate: true, topic, shop };
    }

    const disconnectedCount = await this.disconnectStoreAccounts(
      shop,
      'Shopify app uninstalled by merchant',
    );

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SYSTEM,
        action: 'SHOPIFY_APP_UNINSTALLED',
        resourceType: 'shopify_webhook',
        resourceId: params.webhookId?.trim() || `${topic}:${shop}:${Date.now()}`,
        metadata: {
          topic,
          shopDomain: shop,
          disconnectedCount,
        },
      },
    });

    return { ok: true, duplicate: false, topic, shop, disconnectedCount };
  }
}
