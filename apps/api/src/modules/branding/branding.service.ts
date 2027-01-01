import { BadRequestException, Injectable } from '@nestjs/common';
import { ActorType } from '@prisma/client';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { ColorExtractorService } from './color-extractor.service';
import { UpdateBrandingDto } from './dto/branding.dto';

@Injectable()
export class BrandingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly colorExtractor: ColorExtractorService,
  ) {}

  private async toResponse(profile: {
    id: string;
    userId: string;
    companyName: string;
    logoStorageKey: string | null;
    description: string | null;
    businessEmail: string | null;
    contactNumber: string | null;
    websiteUrl: string | null;
    detectedPrimaryHex: string | null;
    detectedSecondaryHex: string | null;
    primaryColorHex: string;
    secondaryColorHex: string;
    isCustomTheme: boolean;
    updatedAt: Date;
  }) {
    let logoDataUrl: string | null = null;
    if (profile.logoStorageKey) {
      try {
        const buf = await this.storage.readBuffer(profile.logoStorageKey);
        logoDataUrl = `data:image/png;base64,${buf.toString('base64')}`;
      } catch {
        logoDataUrl = null;
      }
    }

    return {
      companyName: profile.companyName,
      description: profile.description,
      businessEmail: profile.businessEmail,
      contactNumber: profile.contactNumber,
      websiteUrl: profile.websiteUrl,
      detectedPrimaryHex: profile.detectedPrimaryHex,
      detectedSecondaryHex: profile.detectedSecondaryHex,
      primaryColorHex: profile.primaryColorHex,
      secondaryColorHex: profile.secondaryColorHex,
      isCustomTheme: profile.isCustomTheme,
      logoDataUrl,
      updatedAt: profile.updatedAt,
    };
  }

  async getBranding(userId: string) {
    const profile = await this.prisma.companyProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      return {
        companyName: '',
        description: '',
        businessEmail: '',
        contactNumber: '',
        websiteUrl: '',
        detectedPrimaryHex: null,
        detectedSecondaryHex: null,
        primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
        secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
        isCustomTheme: false,
        logoDataUrl: null,
        updatedAt: null,
      };
    }

    return this.toResponse(profile);
  }

  async updateBranding(userId: string, dto: UpdateBrandingDto) {
    const saved = await this.prisma.companyProfile.upsert({
      where: { userId },
      update: {
        companyName: dto.companyName.trim(),
        description: dto.description?.trim() || null,
        businessEmail: dto.businessEmail?.trim() || null,
        contactNumber: dto.contactNumber?.trim() || null,
        websiteUrl: dto.websiteUrl?.trim() || null,
        primaryColorHex: dto.primaryColorHex.toUpperCase(),
        secondaryColorHex: dto.secondaryColorHex.toUpperCase(),
        isCustomTheme: dto.isCustomTheme ?? true,
      },
      create: {
        userId,
        companyName: dto.companyName.trim(),
        description: dto.description?.trim() || null,
        businessEmail: dto.businessEmail?.trim() || null,
        contactNumber: dto.contactNumber?.trim() || null,
        websiteUrl: dto.websiteUrl?.trim() || null,
        primaryColorHex: dto.primaryColorHex.toUpperCase(),
        secondaryColorHex: dto.secondaryColorHex.toUpperCase(),
        isCustomTheme: dto.isCustomTheme ?? true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'BRANDING_UPDATED',
        resourceType: 'company_profile',
        resourceId: saved.id,
      },
    });

    return this.toResponse(saved);
  }

  async uploadLogo(userId: string, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Logo image file is required');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('Logo file size must not exceed 5 MB');
    }

    const { normalizedPng, primaryHex, secondaryHex } =
      await this.colorExtractor.processLogoAndExtractColors(file.buffer);

    const existing = await this.prisma.companyProfile.findUnique({
      where: { userId },
      select: { id: true, logoStorageKey: true },
    });

    const stored = await this.storage.saveBuffer(`logos/${userId}`, 'png', normalizedPng);

    if (existing?.logoStorageKey) {
      await this.storage.deleteIfExists(existing.logoStorageKey);
    }

    const saved = await this.prisma.companyProfile.upsert({
      where: { userId },
      update: {
        logoStorageKey: stored.storageKey,
        detectedPrimaryHex: primaryHex,
        detectedSecondaryHex: secondaryHex,
      },
      create: {
        userId,
        companyName: 'My Company',
        logoStorageKey: stored.storageKey,
        detectedPrimaryHex: primaryHex,
        detectedSecondaryHex: secondaryHex,
        primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
        secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
        isCustomTheme: false,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'BRAND_LOGO_UPLOADED',
        resourceType: 'company_profile',
        resourceId: saved.id,
        metadata: { detectedPrimaryHex: primaryHex, detectedSecondaryHex: secondaryHex },
      },
    });

    return this.toResponse(saved);
  }

  async resetTheme(userId: string) {
    const existing = await this.prisma.companyProfile.findUnique({ where: { userId } });

    if (!existing) {
      return this.getBranding(userId);
    }

    const updated = await this.prisma.companyProfile.update({
      where: { userId },
      data: {
        primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
        secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
        isCustomTheme: false,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'BRANDING_RESET_DEFAULT',
        resourceType: 'company_profile',
        resourceId: updated.id,
      },
    });

    return this.toResponse(updated);
  }
}
