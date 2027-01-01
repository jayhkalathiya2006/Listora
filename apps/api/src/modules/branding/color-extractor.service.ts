import { BadRequestException, Injectable } from '@nestjs/common';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import sharp from 'sharp';

interface ColorBucket {
  rSum: number;
  gSum: number;
  bSum: number;
  count: number;
  score: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

@Injectable()
export class ColorExtractorService {
  async processLogoAndExtractColors(buffer: Buffer): Promise<{
    normalizedPng: Buffer;
    primaryHex: string;
    secondaryHex: string;
  }> {
    if (!buffer || buffer.byteLength === 0) {
      throw new BadRequestException('Empty logo file');
    }

    let normalizedPng: Buffer;
    let data: Buffer;
    let info: sharp.OutputInfo;
    try {
      const image = sharp(buffer, { limitInputPixels: 25_000_000 });
      const meta = await image.metadata();
      if (!meta.format || !['png', 'jpeg', 'webp', 'gif', 'svg'].includes(meta.format)) {
        throw new BadRequestException('Unsupported logo image format. Use PNG, JPEG, WEBP, or SVG.');
      }

      // Re-encode to safe normalized PNG (strips metadata and neutralizes SVG scripts)
      normalizedPng = await image
        .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toBuffer();

      const rawResult = await sharp(normalizedPng)
        .resize(64, 64, { fit: 'inside' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      data = rawResult.data;
      info = rawResult.info;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Invalid or corrupted image file');
    }

    const buckets = new Map<string, ColorBucket>();

    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      if (a < 128) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const brightness = (r + g + b) / 3;
      const saturation = max === 0 ? 0 : (max - min) / max;

      // Skip near-white backgrounds
      if (brightness > 242 && saturation < 0.12) continue;

      const qr = r >> 4;
      const qg = g >> 4;
      const qb = b >> 4;
      const key = `${qr}-${qg}-${qb}`;

      const weight = 1 + saturation * 2.5;
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
        existing.score += weight;
      } else {
        buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1, score: weight });
      }
    }

    if (buckets.size === 0) {
      return {
        normalizedPng,
        primaryHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
        secondaryHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
      };
    }

    const sorted = Array.from(buckets.values())
      .map((b) => ({
        rgb: [b.rSum / b.count, b.gSum / b.count, b.bSum / b.count] as [number, number, number],
        score: b.score,
      }))
      .sort((a, b) => b.score - a.score);

    const primaryRgb = sorted[0].rgb;
    const primaryHex = rgbToHex(primaryRgb[0], primaryRgb[1], primaryRgb[2]);

    const secondaryCandidate = sorted.find((c) => colorDistance(c.rgb, primaryRgb) >= 65);
    let secondaryHex: string;

    if (secondaryCandidate) {
      secondaryHex = rgbToHex(
        secondaryCandidate.rgb[0],
        secondaryCandidate.rgb[1],
        secondaryCandidate.rgb[2],
      );
    } else {
      // Derive clean dark slate contrast companion if logo is monochrome
      const lum = 0.299 * primaryRgb[0] + 0.587 * primaryRgb[1] + 0.114 * primaryRgb[2];
      secondaryHex =
        lum > 140
          ? DEFAULT_BRAND_CONFIG.secondaryColorHex
          : rgbToHex(primaryRgb[0] * 0.45, primaryRgb[1] * 0.45, primaryRgb[2] * 0.45);
      if (secondaryHex === primaryHex) {
        secondaryHex = DEFAULT_BRAND_CONFIG.secondaryColorHex;
      }
    }

    return {
      normalizedPng,
      primaryHex,
      secondaryHex,
    };
  }
}
