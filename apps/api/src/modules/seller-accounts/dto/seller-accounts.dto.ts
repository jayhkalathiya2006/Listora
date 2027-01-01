import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class StartOAuthDto {
  @ApiPropertyOptional({
    example: 'Amazon India Official Store',
    description: 'Optional display label; auto-generated if omitted for one-click OAuth.',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  accountLabel?: string;

  @ApiPropertyOptional({ example: 'acme-retail.myshopify.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  shopDomain?: string;

  @ApiPropertyOptional({ description: 'Existing SellerAccount ID when reauthorizing' })
  @IsOptional()
  @IsUUID('4')
  reconnectAccountId?: string;
}

export class ReconnectAccountDto {
  @ApiPropertyOptional({ example: 'Updated Store Label' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  accountLabel?: string;

  @ApiPropertyOptional({ example: 'acme-retail.myshopify.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  shopDomain?: string;
}
