import { BadRequestException } from '@nestjs/common';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import sharp from 'sharp';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { BrandingService } from './branding.service';
import { ColorExtractorService } from './color-extractor.service';

describe('Branding & ColorExtractorService', () => {
  const extractor = new ColorExtractorService();

  it('extracts primary and secondary HEX colors from a real two-tone PNG logo', async () => {
    // Create a 32x32 crimson-red image overlaid with a royal-blue block
    const blueBlock = await sharp({
      create: { width: 14, height: 14, channels: 4, background: { r: 16, g: 96, b: 224, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const logoBuf = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 220, g: 38, b: 38, alpha: 1 } },
    })
      .composite([{ input: blueBlock, top: 2, left: 2 }])
      .png()
      .toBuffer();

    const res = await extractor.processLogoAndExtractColors(logoBuf);

    expect(res.primaryHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(res.secondaryHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(res.primaryHex).not.toBe(res.secondaryHex);
    expect(res.normalizedPng.byteLength).toBeGreaterThan(0);
  });

  it('rejects non-image buffers safely', async () => {
    await expect(
      extractor.processLogoAndExtractColors(Buffer.from('not-an-image-script')),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects corrupted PNG data with BadRequestException instead of 500', async () => {
    const corruptPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFElEQVR42mP8z8AAREYGhgZGBgYABi8B/w8m7H8AAAAASUVORK5CYII=',
      'base64',
    );
    await expect(
      extractor.processLogoAndExtractColors(corruptPng),
    ).rejects.toThrow(BadRequestException);
  });

  it('resets theme colors to platform defaults without removing company info', async () => {
    const updateMock = jest.fn().mockResolvedValue({
      id: 'cp-1',
      userId: 'u-1',
      companyName: 'Acme Seller',
      logoStorageKey: null,
      description: 'Desc',
      businessEmail: null,
      contactNumber: null,
      websiteUrl: null,
      detectedPrimaryHex: '#DC2626',
      detectedSecondaryHex: '#1060E0',
      primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
      secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
      isCustomTheme: false,
      updatedAt: new Date(),
    });

    const service = new BrandingService(
      {
        companyProfile: {
          findUnique: jest.fn().mockResolvedValue({ id: 'cp-1', userId: 'u-1' }),
          update: updateMock,
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as unknown as PrismaService,
      { readBuffer: jest.fn() } as unknown as StorageService,
      extractor,
    );

    const res = await service.resetTheme('u-1');
    expect(res.primaryColorHex).toBe(DEFAULT_BRAND_CONFIG.primaryColorHex);
    expect(res.secondaryColorHex).toBe(DEFAULT_BRAND_CONFIG.secondaryColorHex);
    expect(res.isCustomTheme).toBe(false);
  });

  it('uploads company logo without altering panel theme colors', async () => {
    const logoBuf = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 220, g: 38, b: 38, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const upsertMock = jest.fn().mockImplementation(async ({ create }) => ({
      id: 'cp-2',
      userId: 'u-2',
      companyName: create.companyName,
      logoStorageKey: create.logoStorageKey,
      description: null,
      businessEmail: null,
      contactNumber: null,
      websiteUrl: null,
      detectedPrimaryHex: create.detectedPrimaryHex,
      detectedSecondaryHex: create.detectedSecondaryHex,
      primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
      secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
      isCustomTheme: false,
      updatedAt: new Date(),
    }));

    const service = new BrandingService(
      {
        companyProfile: {
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: upsertMock,
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as unknown as PrismaService,
      {
        saveBuffer: jest.fn().mockResolvedValue({ storageKey: 'logos/u-2/logo.png' }),
        deleteIfExists: jest.fn(),
        readBuffer: jest.fn().mockResolvedValue(logoBuf),
      } as unknown as StorageService,
      extractor,
    );

    const res = await service.uploadLogo('u-2', {
      buffer: logoBuf,
      size: logoBuf.byteLength,
    } as Express.Multer.File);

    expect(res.logoDataUrl).toContain('data:image/png;base64,');
    expect(res.primaryColorHex).toBe(DEFAULT_BRAND_CONFIG.primaryColorHex);
    expect(res.secondaryColorHex).toBe(DEFAULT_BRAND_CONFIG.secondaryColorHex);
    expect(res.isCustomTheme).toBe(false);
  });
});
