import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateBrandingDto {
  @ApiProperty({ example: 'Patel Retail Pvt Ltd' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  companyName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  businessEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true }, { message: 'Website URL must include http:// or https://' })
  websiteUrl?: string;

  @ApiProperty({ example: '#2563EB' })
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'Primary color must be a valid 6-digit HEX code (e.g. #2563EB)',
  })
  primaryColorHex!: string;

  @ApiProperty({ example: '#0F172A' })
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'Secondary color must be a valid 6-digit HEX code (e.g. #0F172A)',
  })
  secondaryColorHex!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCustomTheme?: boolean;
}
