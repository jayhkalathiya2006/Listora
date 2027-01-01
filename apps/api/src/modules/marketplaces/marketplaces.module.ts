import { Global, Module } from '@nestjs/common';
import { MarketplaceRegistryService } from './marketplace-registry.service';
import { MarketplacesController } from './marketplaces.controller';

@Global()
@Module({
  controllers: [MarketplacesController],
  providers: [MarketplaceRegistryService],
  exports: [MarketplaceRegistryService],
})
export class MarketplacesModule {}
