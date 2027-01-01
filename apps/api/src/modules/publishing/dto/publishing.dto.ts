import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListingStatus, MarketplaceCode } from '@prisma/client';
import { ArrayMinSize, IsArray, IsEnum, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';

export class ValidatePreviewDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  productIds!: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  sellerAccountIds!: string[];
}

export class UpsertProductMappingDto {
  @ApiProperty()
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ enum: MarketplaceCode })
  @IsEnum(MarketplaceCode)
  marketplaceCode!: MarketplaceCode;

  @ApiProperty()
  @IsString()
  targetCategoryCode!: string;

  @ApiProperty()
  @IsObject()
  mappedFields!: Record<string, unknown>;
}

export class StartBulkPublishDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  productIds!: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  sellerAccountIds!: string[];
}

export class ListListingsQueryDto {
  @ApiPropertyOptional({ enum: ListingStatus })
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;

  @ApiPropertyOptional({ enum: MarketplaceCode })
  @IsOptional()
  @IsEnum(MarketplaceCode)
  marketplaceCode?: MarketplaceCode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  sellerAccountId?: string;
}
