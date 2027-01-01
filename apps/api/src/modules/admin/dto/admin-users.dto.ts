import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListUsersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class SuspendUserDto {
  @ApiProperty({ example: 'Repeated failed API abuse / policy violation' })
  @IsString()
  @MinLength(3, { message: 'Suspension reason must be at least 3 characters' })
  @MaxLength(500)
  reason!: string;
}

export class ActivateUserDto {
  @ApiPropertyOptional({ example: 'Reviewed and cleared by Super Admin' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
