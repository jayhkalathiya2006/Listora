import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle, PaymentGateway, RefundStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CheckoutPlanDto {
  @ApiProperty()
  @IsUUID('4')
  planId!: string;

  @ApiPropertyOptional({ enum: PaymentGateway, default: PaymentGateway.RAZORPAY })
  @IsOptional()
  @IsEnum(PaymentGateway)
  gateway?: PaymentGateway = PaymentGateway.RAZORPAY;
}

export class CancelPlanDto {
  @ApiProperty({ example: 'Switching business schedule for next quarter' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class CreatePlanDto {
  @ApiProperty({ example: 'GROWTH_PRO' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Growth Pro' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 999 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  priceAmount!: number;

  @ApiPropertyOptional({ default: 'INR' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string = 'INR';

  @ApiProperty({ enum: BillingCycle })
  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  validityDays?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean = true;

  @ApiPropertyOptional({ default: {} })
  @IsOptional()
  @IsObject()
  features?: Record<string, unknown>;
}

export class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  priceAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  validityDays?: number | null;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  features?: Record<string, unknown>;
}

export class AssignFreePlanDto {
  @ApiProperty()
  @IsUUID('4')
  userId!: string;

  @ApiPropertyOptional({ description: 'Optional validity days; null for non-expiring Free Plan' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  validityDays?: number | null;
}

export class RequestRefundDto {
  @ApiProperty()
  @IsUUID('4')
  subscriptionId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  paymentId?: string;

  @ApiProperty({ example: 'Accidental duplicate plan purchase' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class ReviewRefundDto {
  @ApiProperty({ enum: [RefundStatus.APPROVED, RefundStatus.REJECTED, RefundStatus.PROCESSED] })
  @IsEnum(RefundStatus)
  status!: RefundStatus;

  @ApiProperty({ example: 'Submitted within 28-hour window; refund approved.' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  adminDecisionNote!: string;
}
