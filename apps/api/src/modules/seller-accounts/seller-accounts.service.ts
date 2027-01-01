import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AccountEnvironmentMode,
  ActorType,
  ConnectionStatus,
  MarketplaceCode,
  NotificationType,
  SubscriptionStatus,
} from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { ReconnectAccountDto, StartOAuthDto } from './dto/seller-accounts.dto';

export const SAFE_SELLER_ACCOUNT_SELECT = {
  id: true,
  accountLabel: true,
  externalSellerId: true,
  externalStoreName: true,
  storeUrl: true,
  environmentMode: true,
  grantedScopes: true,
  connectionStatus: true,
  lastErrorMessage: true,
  lastSyncedAt: true,
  tokenExpiresAt: true,
  createdAt: true,
  updatedAt: true,
  disconnectedAt: true,
  marketplace: {
    select: {
      id: true,
      code: true,
      displayName: true,
      supportsVariants: true,
      apiAvailabilityStatus: true,
    },
  },
} as const;

@Injectable()
export class SellerAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly registry: MarketplaceRegistryService,
  ) {}

  async listAccounts(userId: string) {
    return this.prisma.sellerAccount.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: SAFE_SELLER_ACCOUNT_SELECT,
    });
  }

  private async enforceAccountLimitIfConfigured(userId: string) {
    const activeSub = await this.prisma.userSubscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
      include: { plan: { select: { maxSellerAccounts: true, name: true } } },
    });

    if (
      activeSub?.plan.maxSellerAccounts !== null &&
      activeSub?.plan.maxSellerAccounts !== undefined
    ) {
      const currentCount = await this.prisma.sellerAccount.count({
        where: { userId, connectionStatus: { not: ConnectionStatus.DISCONNECTED } },
      });
      if (currentCount >= activeSub.plan.maxSellerAccounts) {
        throw new ForbiddenException(
          `Your ${activeSub.plan.name} plan allows up to ${activeSub.plan.maxSellerAccounts} connected seller accounts.`,
        );
      }
    }
  }

  async startOAuthFlow(userId: string, code: MarketplaceCode, dto: StartOAuthDto = {}) {
    const adapter = this.registry.getAdapter(code);
    const caps = adapter.getIntegrationCapabilities();

    if (!caps.oauthAvailable || caps.integrationStatus === 'INTEGRATION_PENDING') {
      throw new BadRequestException({
        code: 'INTEGRATION_PENDING',
        message: `Integration Pending: ${caps.displayName} does not provide an available approved OAuth integration.`,
        approvalDetails: caps.approvalDetails,
      });
    }

    if (!caps.liveConfigured) {
      throw new BadRequestException({
        code: 'OAUTH_NOT_CONFIGURED',
        message: `${caps.displayName} OAuth app credentials are not configured on the server.`,
        missingCredentials: caps.missingCredentials,
        configurationIssues: caps.configurationIssues,
        expectedCallbackPath: caps.expectedCallbackPath,
        approvalDetails: caps.approvalDetails,
      });
    }

    let resolvedLabel = dto.accountLabel?.trim();
    let resolvedShopDomain: string | undefined;

    if (dto.reconnectAccountId) {
      const owned = await this.prisma.sellerAccount.findFirst({
        where: { id: dto.reconnectAccountId, userId },
        include: { marketplace: { select: { code: true } } },
      });
      if (!owned || owned.marketplace.code !== code) {
        throw new NotFoundException('Seller account for reauthorization not found');
      }
      resolvedLabel = resolvedLabel || owned.accountLabel;
      resolvedShopDomain =
        dto.shopDomain?.trim().toLowerCase() ||
        owned.storeUrl?.replace(/^https?:\/\//, '') ||
        undefined;
    } else {
      await this.enforceAccountLimitIfConfigured(userId);
      if (dto.shopDomain?.trim()) {
        resolvedShopDomain = dto.shopDomain.trim().toLowerCase();
      }
      if (!resolvedLabel) {
        const existingCount = await this.prisma.sellerAccount.count({
          where: { userId, marketplace: { code } },
        });
        resolvedLabel = `${caps.displayName} #${existingCount + 1}`;
      }
    }

    const rawState = this.crypto.generateSecureToken(32);
    const stateTokenHash = this.crypto.hashToken(rawState);

    const authorizationUrl = adapter.getOAuthAuthorizationUrl(rawState, {
      shopDomain: resolvedShopDomain,
    });

    if (!authorizationUrl) {
      throw new BadRequestException(`Unable to construct OAuth authorization URL for ${code}`);
    }

    await this.prisma.oAuthState.create({
      data: {
        stateTokenHash,
        userId,
        marketplaceCode: code,
        accountLabel: resolvedLabel,
        shopDomain: resolvedShopDomain || null,
        reconnectAccountId: dto.reconnectAccountId || null,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'SELLER_ACCOUNT_OAUTH_STARTED',
        resourceType: 'oauth_state',
        metadata: { marketplace: code, isReconnect: Boolean(dto.reconnectAccountId) },
      },
    });

    return {
      marketplaceCode: code,
      oauthConfigured: true,
      authorizationUrl,
      expiresInSeconds: 600,
    };
  }

  async handleOAuthCallback(code: MarketplaceCode, query: Record<string, string>) {
    const rawState = query.state;
    if (!rawState) {
      throw new BadRequestException('Missing OAuth state parameter');
    }

    const stateTokenHash = this.crypto.hashToken(rawState);
    const stateRecord = await this.prisma.oAuthState.findUnique({
      where: { stateTokenHash },
    });

    if (!stateRecord) {
      throw new UnauthorizedException('Invalid OAuth state token');
    }
    if (stateRecord.marketplaceCode !== code) {
      throw new UnauthorizedException('OAuth state marketplace mismatch');
    }
    if (stateRecord.usedAt) {
      throw new UnauthorizedException('OAuth state token has already been used (replay blocked)');
    }
    if (stateRecord.expiresAt <= new Date()) {
      throw new UnauthorizedException('OAuth state token has expired. Please restart connection.');
    }

    // Atomic single-use claim to prevent replay attacks
    const claimed = await this.prisma.oAuthState.updateMany({
      where: { id: stateRecord.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new UnauthorizedException('OAuth state token already consumed');
    }

    if (query.error) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: stateRecord.userId,
          action: 'SELLER_ACCOUNT_OAUTH_DENIED',
          resourceType: 'seller_account',
          metadata: { marketplace: code, error: query.error, desc: query.error_description },
        },
      });
      throw new UnauthorizedException(
        query.error_description || query.error || 'Seller denied OAuth authorization',
      );
    }

    const adapter = this.registry.getAdapter(code);
    if (stateRecord.shopDomain && query.shop) {
      const normalizedCallbackShop = query.shop.trim().toLowerCase();
      if (normalizedCallbackShop !== stateRecord.shopDomain.trim().toLowerCase()) {
        throw new UnauthorizedException('OAuth callback shop domain does not match initiated store');
      }
    }
    if (adapter.verifyCallbackSignature) {
      const validSig = adapter.verifyCallbackSignature(query);
      if (!validSig) {
        await this.prisma.auditLog.create({
          data: {
            actorType: ActorType.SYSTEM,
            actorId: stateRecord.userId,
            action: 'SELLER_ACCOUNT_OAUTH_HMAC_INVALID',
            resourceType: 'oauth_state',
            resourceId: stateRecord.id,
            metadata: { marketplace: code },
          },
        });
        throw new UnauthorizedException('Invalid marketplace OAuth callback signature (HMAC)');
      }
    }

    const authCode = query.spapi_oauth_code || query.code;
    if (!authCode) {
      throw new BadRequestException('Missing OAuth authorization code in callback');
    }

    if (!adapter.exchangeAuthorizationCode) {
      throw new BadRequestException(`${code} does not support OAuth code exchange`);
    }

    const tokenResult = await adapter.exchangeAuthorizationCode({
      code: authCode,
      shopDomain: stateRecord.shopDomain || query.shop,
      query,
    });

    const targetEnvironmentMode =
      process.env.MARKETPLACE_MODE === 'live'
        ? AccountEnvironmentMode.LIVE
        : AccountEnvironmentMode.SANDBOX;

    const health = await adapter.verifyConnection(
      tokenResult.rawCredentials,
      targetEnvironmentMode,
    );

    if (!health.ok) {
      throw new UnauthorizedException(
        health.message || `Live verification failed after OAuth exchange for ${code}`,
      );
    }

    const marketplace = await this.prisma.marketplace.findUnique({ where: { code } });
    if (!marketplace) {
      throw new NotFoundException(`Marketplace ${code} not found`);
    }

    const encrypted = this.crypto.encryptSecret(JSON.stringify(tokenResult.rawCredentials));
    const externalSellerId =
      health.externalSellerId ||
      tokenResult.externalSellerId ||
      query.selling_partner_id ||
      stateRecord.shopDomain ||
      `${code}-LIVE-${Date.now()}`;
    const externalStoreName =
      health.externalStoreName || tokenResult.externalStoreName || stateRecord.accountLabel;

    let savedAccount;

    if (stateRecord.reconnectAccountId) {
      const existingOwned = await this.prisma.sellerAccount.findFirst({
        where: { id: stateRecord.reconnectAccountId, userId: stateRecord.userId },
      });
      if (!existingOwned) {
        throw new NotFoundException('Target account for reauthorization no longer exists');
      }
      savedAccount = await this.prisma.sellerAccount.update({
        where: { id: existingOwned.id },
        data: {
          accountLabel: externalStoreName || stateRecord.accountLabel,
          externalSellerId,
          externalStoreName,
          storeUrl: tokenResult.storeUrl || existingOwned.storeUrl,
          environmentMode: targetEnvironmentMode,
          grantedScopes: tokenResult.grantedScopes || existingOwned.grantedScopes,
          connectionStatus: ConnectionStatus.CONNECTED,
          lastErrorMessage: null,
          disconnectedAt: null,
          lastSyncedAt: new Date(),
          tokenExpiresAt: tokenResult.tokenExpiresAt ?? null,
          encryptedCredentials: encrypted.ciphertext,
          credentialsIv: encrypted.iv,
          credentialsTag: encrypted.tag,
        },
        select: SAFE_SELLER_ACCOUNT_SELECT,
      });
    } else {
      if (typeof this.prisma.sellerAccount.findFirst === 'function') {
        const duplicateStore = await this.prisma.sellerAccount.findFirst({
          where: {
            userId: stateRecord.userId,
            marketplaceId: marketplace.id,
            externalSellerId,
            connectionStatus: { not: ConnectionStatus.DISCONNECTED },
          },
          select: { id: true, accountLabel: true, externalStoreName: true },
        });
        if (duplicateStore) {
          throw new ConflictException(
            `${externalStoreName || duplicateStore.externalStoreName || duplicateStore.accountLabel} is already connected. Use Reconnect on the existing account to reauthorize.`,
          );
        }
      }

      savedAccount = await this.prisma.sellerAccount.upsert({
        where: {
          userId_marketplaceId_externalSellerId: {
            userId: stateRecord.userId,
            marketplaceId: marketplace.id,
            externalSellerId,
          },
        },
        update: {
          accountLabel: externalStoreName || stateRecord.accountLabel,
          externalStoreName,
          storeUrl: tokenResult.storeUrl || null,
          environmentMode: targetEnvironmentMode,
          grantedScopes: tokenResult.grantedScopes || null,
          connectionStatus: ConnectionStatus.CONNECTED,
          lastErrorMessage: null,
          disconnectedAt: null,
          lastSyncedAt: new Date(),
          tokenExpiresAt: tokenResult.tokenExpiresAt ?? null,
          encryptedCredentials: encrypted.ciphertext,
          credentialsIv: encrypted.iv,
          credentialsTag: encrypted.tag,
        },
        create: {
          userId: stateRecord.userId,
          marketplaceId: marketplace.id,
          accountLabel: externalStoreName || stateRecord.accountLabel,
          externalSellerId,
          externalStoreName,
          storeUrl: tokenResult.storeUrl || null,
          environmentMode: targetEnvironmentMode,
          grantedScopes: tokenResult.grantedScopes || null,
          connectionStatus: ConnectionStatus.CONNECTED,
          lastErrorMessage: null,
          lastSyncedAt: new Date(),
          tokenExpiresAt: tokenResult.tokenExpiresAt ?? null,
          encryptedCredentials: encrypted.ciphertext,
          credentialsIv: encrypted.iv,
          credentialsTag: encrypted.tag,
          keyVersion: 1,
        },
        select: SAFE_SELLER_ACCOUNT_SELECT,
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: stateRecord.userId,
        action:
          targetEnvironmentMode === AccountEnvironmentMode.LIVE
            ? 'SELLER_ACCOUNT_LIVE_CONNECTED'
            : 'SELLER_ACCOUNT_SANDBOX_OAUTH_CONNECTED',
        resourceType: 'seller_account',
        resourceId: savedAccount.id,
        metadata: { marketplace: code, externalSellerId, environmentMode: targetEnvironmentMode },
      },
    });

    return savedAccount;
  }

  async disconnectAccount(userId: string, accountId: string) {
    const account = await this.prisma.sellerAccount.findFirst({
      where: { id: accountId, userId },
      select: { id: true, accountLabel: true },
    });
    if (!account) {
      throw new NotFoundException('Seller account not found');
    }

    // Overwrite encrypted credentials with empty payload when disconnected
    const cleared = this.crypto.encryptSecret(JSON.stringify({}));

    const updated = await this.prisma.sellerAccount.update({
      where: { id: accountId },
      data: {
        connectionStatus: ConnectionStatus.DISCONNECTED,
        disconnectedAt: new Date(),
        lastErrorMessage: 'Disconnected by user',
        tokenExpiresAt: null,
        encryptedCredentials: cleared.ciphertext,
        credentialsIv: cleared.iv,
        credentialsTag: cleared.tag,
      },
      select: SAFE_SELLER_ACCOUNT_SELECT,
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'SELLER_ACCOUNT_DISCONNECTED',
        resourceType: 'seller_account',
        resourceId: accountId,
      },
    });

    return updated;
  }

  async reconnectAccount(userId: string, accountId: string, dto: ReconnectAccountDto = {}) {
    const account = await this.prisma.sellerAccount.findFirst({
      where: { id: accountId, userId },
      include: { marketplace: { select: { code: true } } },
    });
    if (!account) {
      throw new NotFoundException('Seller account not found');
    }

    return this.startOAuthFlow(userId, account.marketplace.code, {
      accountLabel: dto.accountLabel || account.accountLabel,
      shopDomain: dto.shopDomain || account.storeUrl?.replace(/^https?:\/\//, '') || undefined,
      reconnectAccountId: account.id,
    });
  }

  async verifyAccountHealth(userId: string, accountId: string) {
    const account = await this.prisma.sellerAccount.findFirst({
      where: { id: accountId, userId },
      include: { marketplace: { select: { code: true, displayName: true } } },
    });
    if (!account) {
      throw new NotFoundException('Seller account not found');
    }

    if (account.connectionStatus === ConnectionStatus.DISCONNECTED) {
      throw new BadRequestException(
        'This seller account is disconnected. Click Reconnect to authorize via OAuth.',
      );
    }

    const decryptedJson = this.crypto.decryptSecret(
      account.encryptedCredentials,
      account.credentialsIv,
      account.credentialsTag,
    );
    const credentials = JSON.parse(decryptedJson) as Record<string, unknown>;

    const adapter = this.registry.getAdapter(account.marketplace.code);
    const health = await adapter.verifyConnection(credentials, account.environmentMode);

    let reEncrypted: { ciphertext: string; iv: string; tag: string } | null = null;
    if (health.refreshedCredentials) {
      reEncrypted = this.crypto.encryptSecret(JSON.stringify(health.refreshedCredentials));
    }

    const updated = await this.prisma.sellerAccount.update({
      where: { id: accountId },
      data: {
        connectionStatus: health.status,
        lastErrorMessage: health.ok ? null : health.message || 'Connection issue detected',
        lastSyncedAt: new Date(),
        externalStoreName: health.externalStoreName || account.externalStoreName,
        tokenExpiresAt:
          health.tokenExpiresAt !== undefined ? health.tokenExpiresAt : account.tokenExpiresAt,
        ...(reEncrypted
          ? {
              encryptedCredentials: reEncrypted.ciphertext,
              credentialsIv: reEncrypted.iv,
              credentialsTag: reEncrypted.tag,
            }
          : {}),
      },
      select: SAFE_SELLER_ACCOUNT_SELECT,
    });

    if (!health.ok) {
      await this.prisma.notification.create({
        data: {
          userId,
          type: NotificationType.ACCOUNT_REAUTH,
          title: `Action Required: ${account.accountLabel}`,
          body:
            health.message ||
            'An API permission or token expiration issue requires your attention.',
          actionUrl: '/seller-accounts',
        },
      });
    }

    return updated;
  }

  async getDecryptedCredentialsForUser(userId: string, accountId: string) {
    const account = await this.prisma.sellerAccount.findFirst({
      where: { id: accountId, userId },
      include: { marketplace: true },
    });
    if (!account) {
      throw new NotFoundException('Seller account not found');
    }
    const raw = this.crypto.decryptSecret(
      account.encryptedCredentials,
      account.credentialsIv,
      account.credentialsTag,
    );
    return {
      account,
      credentials: JSON.parse(raw) as Record<string, unknown>,
    };
  }
}
