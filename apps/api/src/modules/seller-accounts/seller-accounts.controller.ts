import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MarketplaceCode } from '@prisma/client';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { ShopifyAdapter } from '../marketplaces/adapters/shopify.adapter';
import { MarketplaceRegistryService } from '../marketplaces/marketplace-registry.service';
import { ReconnectAccountDto, StartOAuthDto } from './dto/seller-accounts.dto';
import { SellerAccountsService } from './seller-accounts.service';

@ApiTags('Seller Accounts')
@Controller('seller-accounts')
export class SellerAccountsController {
  constructor(
    private readonly sellerAccountsService: SellerAccountsService,
    private readonly registry: MarketplaceRegistryService,
  ) { }

  @Get()
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  listAccounts(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerAccountsService.listAccounts(user.id);
  }

  @Post('oauth/:code/start')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  startOAuth(
    @CurrentUser() user: AuthenticatedUser,
    @Param('code', new ParseEnumPipe(MarketplaceCode)) code: MarketplaceCode,
    @Body() dto: StartOAuthDto,
  ) {
    return this.sellerAccountsService.startOAuthFlow(user.id, code, dto);
  }

  @Get('oauth/SHOPIFY/install')
  async shopifyInstallEntry(
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    const webBase = (process.env.WEB_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    try {
      const shop = ShopifyAdapter.normalizeAndValidateShopDomain(query.shop);
      const adapter = this.registry.getAdapter(MarketplaceCode.SHOPIFY);
      if (!adapter.verifyCallbackSignature || !adapter.verifyCallbackSignature(query)) {
        throw new UnauthorizedException('Invalid Shopify installation request signature (HMAC)');
      }
      const params = new URLSearchParams({
        shopifyInstall: '1',
        shop,
        hmac: query.hmac,
      });
      if (query.timestamp) params.set('timestamp', query.timestamp);
      if (query.host) params.set('host', query.host);
      return res.redirect(`${webBase}/seller-accounts?${params.toString()}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Invalid Shopify installation request';
      const params = new URLSearchParams({
        oauthStatus: 'error',
        marketplace: MarketplaceCode.SHOPIFY,
        message: msg,
      });
      return res.redirect(`${webBase}/seller-accounts?${params.toString()}`);
    }
  }

  @Get('oauth/:code/callback')
  async oauthCallback(
    @Param('code', new ParseEnumPipe(MarketplaceCode)) code: MarketplaceCode,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    const webBase = (process.env.WEB_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    try {
      const account = await this.sellerAccountsService.handleOAuthCallback(code, query);
      const params = new URLSearchParams({
        oauthStatus: 'connected',
        marketplace: code,
        accountLabel: account.accountLabel,
        storeName: account.externalStoreName || account.accountLabel,
      });
      return res.redirect(`${webBase}/seller-accounts?${params.toString()}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'OAuth authorization could not be completed';
      const params = new URLSearchParams({
        oauthStatus: 'error',
        marketplace: code,
        message: msg,
      });
      return res.redirect(`${webBase}/seller-accounts?${params.toString()}`);
    }
  }

  @Post(':id/disconnect')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  disconnectAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sellerAccountsService.disconnectAccount(user.id, id);
  }

  @Post(':id/reconnect')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  reconnectAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReconnectAccountDto,
  ) {
    return this.sellerAccountsService.reconnectAccount(user.id, id, dto);
  }

  @Post(':id/verify')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  verifyHealth(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sellerAccountsService.verifyAccountHealth(user.id, id);
  }
}
