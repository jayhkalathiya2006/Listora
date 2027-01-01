import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { ActorType } from '@prisma/client';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.module';

class ContactInquiryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  message!: string;
}

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  @Get('landing-data')
  async getLandingData() {
    const [marketplaces, plans] = await Promise.all([
      this.prisma.marketplace.findMany({
        where: { isActive: true },
        orderBy: { displayName: 'asc' },
        select: {
          code: true,
          displayName: true,
          supportsVariants: true,
          apiAvailabilityStatus: true,
        },
      }),
      this.prisma.pricingPlan.findMany({
        where: { isActive: true, isPublic: true },
        orderBy: [{ priceAmount: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          priceAmount: true,
          currency: true,
          billingCycle: true,
          validityDays: true,
          isFreePlan: true,
          features: true,
        },
      }),
    ]);

    return {
      appName: this.configService.get<string>('APP_NAME') || 'Listora',
      marketplaces,
      plans: plans.map((p) => ({
        ...p,
        priceAmount: Number(p.priceAmount),
      })),
    };
  }

  @Post('contact')
  async submitContact(@Body() dto: ContactInquiryDto) {
    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SYSTEM,
        action: 'PUBLIC_CONTACT_INQUIRY',
        resourceType: 'contact_inquiry',
        metadata: {
          name: dto.name.trim(),
          email: dto.email.trim().toLowerCase(),
          message: dto.message.trim(),
        },
      },
    });

    return {
      ok: true,
      message: 'Your inquiry has been recorded. Our team will reach out shortly.',
    };
  }
}

@Module({
  controllers: [PublicController],
})
export class PublicModule {}
