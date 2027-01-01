import { Injectable, NotFoundException } from '@nestjs/common';
import { MarketplaceCode } from '@prisma/client';
import { MARKETPLACE_DEFINITIONS } from '@listing/shared';
import { PrismaService } from '../../common/prisma/prisma.module';
import { AmazonAdapter } from './adapters/amazon.adapter';
import { FlipkartAdapter } from './adapters/flipkart.adapter';
import { MeeshoAdapter } from './adapters/meesho.adapter';
import { ShopifyAdapter } from './adapters/shopify.adapter';
import { MarketplaceAdapter } from './marketplace-adapter.interface';

@Injectable()
export class MarketplaceRegistryService {
  private readonly adapters: Map<MarketplaceCode, MarketplaceAdapter>;

  constructor(private readonly prisma: PrismaService) {
    this.adapters = new Map<MarketplaceCode, MarketplaceAdapter>([
      [MarketplaceCode.AMAZON, new AmazonAdapter()],
      [MarketplaceCode.FLIPKART, new FlipkartAdapter()],
      [MarketplaceCode.MEESHO, new MeeshoAdapter()],
      [MarketplaceCode.SHOPIFY, new ShopifyAdapter()],
    ]);
  }

  getAdapter(code: MarketplaceCode): MarketplaceAdapter {
    const adapter = this.adapters.get(code);
    if (!adapter) {
      throw new NotFoundException(`No adapter registered for marketplace ${code}`);
    }
    return adapter;
  }

  async listSupportedMarketplaces() {
    const rows = await this.prisma.marketplace.findMany({
      where: { isActive: true },
      include: { categorySchemas: true },
      orderBy: { displayName: 'asc' },
    });

    if (rows.length > 0) {
      return rows.map((m) => {
        const adapter = this.adapters.get(m.code);
        const capabilities = adapter?.getIntegrationCapabilities();
        return {
          ...m,
          apiNote:
            MARKETPLACE_DEFINITIONS[m.code as unknown as keyof typeof MARKETPLACE_DEFINITIONS]
              ?.apiNote || '',
          capabilities,
        };
      });
    }

    return Object.values(MARKETPLACE_DEFINITIONS).map((def) => {
      const adapter = this.adapters.get(def.code as unknown as MarketplaceCode);
      return {
        ...def,
        capabilities: adapter?.getIntegrationCapabilities(),
      };
    });
  }
}
