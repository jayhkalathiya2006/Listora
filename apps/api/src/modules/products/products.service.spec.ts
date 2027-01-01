import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ProductSource, ProductStatus } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  it('enforces unique SKU per user on creation', async () => {
    const service = new ProductsService(
      {
        product: { findUnique: jest.fn().mockResolvedValue({ id: 'p-1' }) },
      } as unknown as PrismaService,
      {} as StorageService,
    );

    await expect(
      service.createProduct('u-1', {
        title: 'Test Product',
        description: 'Desc',
        sku: 'SKU-100',
        category: 'APPAREL',
        price: 499,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('duplicates a product as DRAFT with independent SKU and cloned images', async () => {
    const saveBuffer = jest.fn().mockResolvedValue({ storageKey: 'products/u-1/cloned.jpg', sizeBytes: 120 });
    const createMock = jest.fn().mockImplementation(({ data }) =>
      Promise.resolve({ id: 'p-2', ...data, price: 499 }),
    );

    const service = new ProductsService(
      {
        product: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'p-1',
            userId: 'u-1',
            title: 'Oxford Shirt',
            description: 'Cotton',
            sku: 'OX-1',
            category: 'APPAREL',
            subcategory: 'Shirts',
            price: 499,
            currency: 'INR',
            stockQuantity: 25,
            attributes: { brand: 'Acme' },
            variants: [{ variantSku: 'OX-1-M', size: 'M', color: 'Blue', priceOverride: null, stockQuantity: 10 }],
            images: [
              {
                storageKey: 'products/u-1/orig.jpg',
                originalFilename: 'shirt.jpg',
                mimeType: 'image/jpeg',
                sizeBytes: 100,
                sortOrder: 0,
                isPrimary: true,
              },
            ],
          }),
          create: createMock,
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as unknown as PrismaService,
      {
        readBuffer: jest.fn().mockResolvedValue(Buffer.from('img')),
        saveBuffer,
      } as unknown as StorageService,
    );

    const duplicated = await service.duplicateProduct('u-1', 'p-1');
    expect(duplicated.status).toBe(ProductStatus.DRAFT);
    expect(duplicated.source).toBe(ProductSource.DUPLICATED);
    expect(duplicated.sku).toContain('OX-1-COPY-');
    expect(saveBuffer).toHaveBeenCalledTimes(1);
  });

  it('validates and sanitizes uploaded product images via sharp and rejects non-images', async () => {
    const validPng = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();

    const createImage = jest.fn().mockResolvedValue({ id: 'img-1', isPrimary: true });
    const service = new ProductsService(
      {
        product: { findFirst: jest.fn().mockResolvedValue({ id: 'p-1', images: [] }) },
        productImage: { create: createImage },
      } as unknown as PrismaService,
      {
        saveBuffer: jest.fn().mockResolvedValue({ storageKey: 'products/u-1/a.jpg', sizeBytes: validPng.byteLength }),
      } as unknown as StorageService,
    );

    const uploaded = await service.uploadImages('u-1', 'p-1', [
      { buffer: validPng, originalname: 'photo.png', mimetype: 'image/png', size: validPng.byteLength } as Express.Multer.File,
    ]);
    expect(uploaded).toHaveLength(1);

    await expect(
      service.uploadImages('u-1', 'p-1', [
        { buffer: Buffer.from('<html>alert(1)</html>'), originalname: 'bad.png', mimetype: 'image/png', size: 30 } as Express.Multer.File,
      ]),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects accessing another user product', async () => {
    const service = new ProductsService(
      { product: { findFirst: jest.fn().mockResolvedValue(null) } } as unknown as PrismaService,
      {} as StorageService,
    );
    await expect(service.getProduct('other-user', 'p-1')).rejects.toThrow(NotFoundException);
  });
});
