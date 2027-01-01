import { Module } from '@nestjs/common';
import { BrandingController } from './branding.controller';
import { BrandingService } from './branding.service';
import { ColorExtractorService } from './color-extractor.service';

@Module({
  controllers: [BrandingController],
  providers: [BrandingService, ColorExtractorService],
  exports: [BrandingService],
})
export class BrandingModule {}
