import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserJwtGuard } from '../../common/guards/auth.guards';
import { MarketplaceRegistryService } from './marketplace-registry.service';

@ApiTags('Marketplaces')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('marketplaces')
export class MarketplacesController {
  constructor(private readonly registry: MarketplaceRegistryService) {}

  @Get()
  listAll() {
    return this.registry.listSupportedMarketplaces();
  }
}
