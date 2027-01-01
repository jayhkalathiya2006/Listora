import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, Prisma, ProductSource, ProductStatus } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { CreateProductDto, ListProductsQueryDto, UpdateProductDto } from './dto/products.dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async listProducts(userId: string, query: ListProductsQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ProductWhereInput = { userId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.category?.trim()) {
      where.category = { equals: query.category.trim(), mode: 'insensitive' };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          images: {
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            take: 1,
          },
          _count: {
            select: {
              variants: true,
              images: true,
              listingRecords: true,
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: items.map((p) => ({
        ...p,
        price: Number(p.price),
        primaryImageId: p.images[0]?.id || null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getProduct(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, userId },
      include: {
        variants: { orderBy: { createdAt: 'asc' } },
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        marketplaceMappings: {
          include: {
            marketplace: { select: { code: true, displayName: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      ...product,
      price: Number(product.price),
      variants: product.variants.map((v) => ({
        ...v,
        priceOverride: v.priceOverride !== null ? Number(v.priceOverride) : null,
      })),
    };
  }

  async createProduct(userId: string, dto: CreateProductDto) {
    const normalizedSku = dto.sku.trim();
    const existingSku = await this.prisma.product.findUnique({
      where: { userId_sku: { userId, sku: normalizedSku } },
      select: { id: true },
    });
    if (existingSku) {
      throw new ConflictException(`Product with SKU "${normalizedSku}" already exists`);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          userId,
          title: dto.title.trim(),
          description: dto.description.trim(),
          sku: normalizedSku,
          category: dto.category.trim(),
          subcategory: dto.subcategory?.trim() || null,
          price: dto.price,
          currency: (dto.currency || 'INR').toUpperCase(),
          stockQuantity: dto.stockQuantity ?? 0,
          attributes: (dto.attributes || {}) as Prisma.InputJsonValue,
          status: dto.status || ProductStatus.DRAFT,
          source: ProductSource.MANUAL,
          variants: dto.variants?.length
            ? {
                create: dto.variants.map((v) => ({
                  variantSku: v.variantSku.trim(),
                  size: v.size?.trim() || null,
                  color: v.color?.trim() || null,
                  priceOverride: v.priceOverride ?? null,
                  stockQuantity: v.stockQuantity ?? 0,
                })),
              }
            : undefined,
        },
        include: { variants: true, images: true },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'PRODUCT_CREATED',
          resourceType: 'product',
          resourceId: product.id,
          metadata: { sku: product.sku, status: product.status },
        },
      });

      return product;
    });

    return { ...created, price: Number(created.price) };
  }

  async updateProduct(userId: string, productId: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, userId },
      select: { id: true, sku: true },
    });
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    if (dto.sku && dto.sku.trim() !== existing.sku) {
      const conflict = await this.prisma.product.findUnique({
        where: { userId_sku: { userId, sku: dto.sku.trim() } },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException(`Another product already uses SKU "${dto.sku.trim()}"`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.variants !== undefined) {
        await tx.productVariant.deleteMany({ where: { productId } });
        if (dto.variants.length > 0) {
          await tx.productVariant.createMany({
            data: dto.variants.map((v) => ({
              productId,
              variantSku: v.variantSku.trim(),
              size: v.size?.trim() || null,
              color: v.color?.trim() || null,
              priceOverride: v.priceOverride ?? null,
              stockQuantity: v.stockQuantity ?? 0,
            })),
          });
        }
      }

      const product = await tx.product.update({
        where: { id: productId },
        data: {
          title: dto.title?.trim(),
          description: dto.description?.trim(),
          sku: dto.sku?.trim(),
          category: dto.category?.trim(),
          subcategory: dto.subcategory === null ? null : dto.subcategory?.trim(),
          price: dto.price,
          currency: dto.currency?.toUpperCase(),
          stockQuantity: dto.stockQuantity,
          attributes: dto.attributes as Prisma.InputJsonValue | undefined,
          status: dto.status,
        },
        include: {
          variants: true,
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'PRODUCT_UPDATED',
          resourceType: 'product',
          resourceId: productId,
        },
      });

      return product;
    });

    return { ...updated, price: Number(updated.price) };
  }

  async deleteProduct(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, userId },
      include: { images: { select: { storageKey: true } } },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.prisma.product.delete({ where: { id: productId } });
    await Promise.all(product.images.map((img) => this.storage.deleteIfExists(img.storageKey)));

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'PRODUCT_DELETED',
        resourceType: 'product',
        resourceId: productId,
        metadata: { sku: product.sku },
      },
    });

    return { deleted: true };
  }

  async duplicateProduct(userId: string, productId: string) {
    const source = await this.prisma.product.findFirst({
      where: { id: productId, userId },
      include: { variants: true, images: true },
    });
    if (!source) {
      throw new NotFoundException('Product not found');
    }

    const suffix = Date.now().toString(36).toUpperCase().slice(-5);
    const clonedSku = `${source.sku}-COPY-${suffix}`.slice(0, 100);

    // Clone stored image files independently so deleting either product never breaks the other
    const clonedImages: Array<{
      storageKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      sortOrder: number;
      isPrimary: boolean;
    }> = [];

    for (const img of source.images) {
      try {
        const buf = await this.storage.readBuffer(img.storageKey);
        const saved = await this.storage.saveBuffer(`products/${userId}`, 'jpg', buf);
        clonedImages.push({
          storageKey: saved.storageKey,
          originalFilename: img.originalFilename,
          mimeType: img.mimeType,
          sizeBytes: saved.sizeBytes,
          sortOrder: img.sortOrder,
          isPrimary: img.isPrimary,
        });
      } catch {
        // Skip unreadable image file
      }
    }

    const duplicated = await this.prisma.product.create({
      data: {
        userId,
        title: `${source.title} (Copy)`.slice(0, 255),
        description: source.description,
        sku: clonedSku,
        category: source.category,
        subcategory: source.subcategory,
        price: source.price,
        currency: source.currency,
        stockQuantity: source.stockQuantity,
        attributes: source.attributes as Prisma.InputJsonValue,
        status: ProductStatus.DRAFT,
        source: ProductSource.DUPLICATED,
        variants: source.variants.length
          ? {
              create: source.variants.map((v, idx) => ({
                variantSku: `${v.variantSku}-COPY-${suffix}-${idx + 1}`.slice(0, 100),
                size: v.size,
                color: v.color,
                priceOverride: v.priceOverride,
                stockQuantity: v.stockQuantity,
              })),
            }
          : undefined,
        images: clonedImages.length ? { create: clonedImages } : undefined,
      },
      include: { variants: true, images: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'PRODUCT_DUPLICATED',
        resourceType: 'product',
        resourceId: duplicated.id,
        metadata: { sourceProductId: productId, newSku: duplicated.sku },
      },
    });

    return { ...duplicated, price: Number(duplicated.price) };
  }

  async uploadImages(userId: string, productId: string, files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
      throw new BadRequestException('At least one product image file is required');
    }

    const product = await this.prisma.product.findFirst({
      where: { id: productId, userId },
      include: { images: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (product.images.length + files.length > 10) {
      throw new BadRequestException('A maximum of 10 images per product is allowed');
    }

    const createdImages = [];
    let nextOrder = product.images.length;
    const hasPrimary = product.images.some((i) => i.isPrimary);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 5 * 1024 * 1024) {
        throw new BadRequestException(`Image ${file.originalname} exceeds 5 MB limit`);
      }

      let normalizedJpeg: Buffer;
      try {
        const meta = await sharp(file.buffer, { limitInputPixels: 25_000_000 }).metadata();
        if (!meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) {
          throw new BadRequestException('Product images must be PNG, JPEG, or WEBP');
        }
        normalizedJpeg = await sharp(file.buffer)
          .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 88 })
          .toBuffer();
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        throw new BadRequestException(`Invalid image file: ${file.originalname}`);
      }

      const stored = await this.storage.saveBuffer(`products/${userId}`, 'jpg', normalizedJpeg);
      const record = await this.prisma.productImage.create({
        data: {
          productId,
          storageKey: stored.storageKey,
          originalFilename: file.originalname.slice(0, 255),
          mimeType: 'image/jpeg',
          sizeBytes: stored.sizeBytes,
          sortOrder: nextOrder++,
          isPrimary: !hasPrimary && i === 0,
        },
      });
      createdImages.push(record);
    }

    return createdImages;
  }

  async getImageBuffer(userId: string, productId: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId, product: { userId } },
    });
    if (!image) {
      throw new NotFoundException('Product image not found');
    }
    const buffer = await this.storage.readBuffer(image.storageKey);
    return { buffer, mimeType: image.mimeType };
  }

  async setPrimaryImage(userId: string, productId: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId, product: { userId } },
    });
    if (!image) {
      throw new NotFoundException('Product image not found');
    }

    await this.prisma.$transaction([
      this.prisma.productImage.updateMany({ where: { productId }, data: { isPrimary: false } }),
      this.prisma.productImage.update({ where: { id: imageId }, data: { isPrimary: true } }),
    ]);

    return { ok: true };
  }

  async deleteImage(userId: string, productId: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId, product: { userId } },
    });
    if (!image) {
      throw new NotFoundException('Product image not found');
    }

    await this.prisma.productImage.delete({ where: { id: imageId } });
    await this.storage.deleteIfExists(image.storageKey);

    if (image.isPrimary) {
      const nextFirst = await this.prisma.productImage.findFirst({
        where: { productId },
        orderBy: { sortOrder: 'asc' },
      });
      if (nextFirst) {
        await this.prisma.productImage.update({
          where: { id: nextFirst.id },
          data: { isPrimary: true },
        });
      }
    }

    return { deleted: true };
  }
}
