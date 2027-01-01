import { Injectable } from '@nestjs/common';
import { MappingValidationStatus, MarketplaceCode } from '@prisma/client';
import { MARKETPLACE_DEFINITIONS, MarketplaceFieldRequirement } from '@listing/shared';

export interface ProductLikeForValidation {
  id: string;
  title: string;
  description: string;
  sku: string;
  category: string;
  subcategory?: string | null;
  price: number | { toString(): string };
  currency: string;
  stockQuantity: number;
  attributes: unknown;
  variants?: Array<{
    variantSku: string;
    size?: string | null;
    color?: string | null;
    priceOverride?: number | { toString(): string } | null;
    stockQuantity: number;
  }>;
  images?: Array<{ id: string; storageKey: string }>;
  marketplaceMappings?: Array<{
    marketplace: { code: MarketplaceCode };
    targetCategoryCode: string;
    mappedFields: unknown;
  }>;
}

export interface ValidationIssue {
  field: string;
  severity: 'ERROR' | 'WARNING';
  message: string;
}

export interface ValidatedMarketplaceResult {
  marketplaceCode: MarketplaceCode;
  targetCategoryCode: string;
  mappedFields: Record<string, unknown>;
  validationStatus: MappingValidationStatus;
  issues: ValidationIssue[];
}

function getNestedAttr(obj: Record<string, unknown>, path: string | undefined): unknown {
  if (!path) return undefined;
  if (path === 'title') return obj.title;
  if (path === 'category') return obj.category;
  if (path.startsWith('attributes.')) {
    const key = path.slice('attributes.'.length);
    const attrs = (obj.attributes || {}) as Record<string, unknown>;
    return attrs[key];
  }
  return obj[path];
}

@Injectable()
export class ValidationMappingService {
  validateAndMapForMarketplace(
    product: ProductLikeForValidation,
    marketplaceCode: MarketplaceCode,
  ): ValidatedMarketplaceResult {
    const def = MARKETPLACE_DEFINITIONS[marketplaceCode as unknown as keyof typeof MARKETPLACE_DEFINITIONS];
    const savedMapping = product.marketplaceMappings?.find(
      (m) => m.marketplace.code === marketplaceCode,
    );

    const defaultCat =
      def.supportedCategories.find((c) => c.code === product.category) || def.supportedCategories[0];
    const targetCategoryCode = savedMapping?.targetCategoryCode || defaultCat.code;
    const categoryDef =
      def.supportedCategories.find((c) => c.code === targetCategoryCode) || defaultCat;

    const savedFields = (savedMapping?.mappedFields || {}) as Record<string, unknown>;
    const rawProductObj = {
      title: product.title,
      category: product.category,
      attributes: (product.attributes || {}) as Record<string, unknown>,
    };

    const mappedFields: Record<string, unknown> = {};
    const issues: ValidationIssue[] = [];

    if (!product.title || product.title.trim().length < 2) {
      issues.push({ field: 'title', severity: 'ERROR', message: 'Product title is missing.' });
    } else if (product.title.length > def.maxTitleLength) {
      issues.push({
        field: 'title',
        severity: 'ERROR',
        message: `Title exceeds ${def.displayName} max length (${def.maxTitleLength} chars).`,
      });
    }

    const numericPrice = Number(product.price);
    if (Number.isNaN(numericPrice) || numericPrice <= 0) {
      issues.push({
        field: 'price',
        severity: 'ERROR',
        message: 'Selling price must be greater than 0.',
      });
    }

    const imgCount = product.images?.length ?? 0;
    if (imgCount < def.minImages) {
      issues.push({
        field: 'images',
        severity: 'WARNING',
        message: `${def.displayName} recommends at least ${def.minImages} product image(s).`,
      });
    }

    for (const reqField of categoryDef.requiredFields as MarketplaceFieldRequirement[]) {
      const candidate =
        savedFields[reqField.key] ??
        getNestedAttr(rawProductObj, reqField.commonSourceField);

      const isEmpty =
        candidate === undefined ||
        candidate === null ||
        String(candidate).trim() === '';

      if (!isEmpty) {
        mappedFields[reqField.key] = candidate;
        if (reqField.maxLength && String(candidate).length > reqField.maxLength) {
          issues.push({
            field: reqField.key,
            severity: 'ERROR',
            message: `${reqField.label} exceeds ${reqField.maxLength} characters.`,
          });
        }
        if (
          reqField.type === 'select' &&
          reqField.options?.length &&
          !reqField.options.includes(String(candidate))
        ) {
          issues.push({
            field: reqField.key,
            severity: 'WARNING',
            message: `${reqField.label} value "${String(candidate)}" should match: ${reqField.options.join(', ')}.`,
          });
        }
      } else if (reqField.required) {
        issues.push({
          field: reqField.key,
          severity: 'ERROR',
          message: `Missing required ${def.displayName} field: ${reqField.label}.`,
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === 'ERROR');
    const hasWarnings = issues.some((i) => i.severity === 'WARNING');

    const validationStatus = hasErrors
      ? MappingValidationStatus.INVALID
      : hasWarnings
        ? MappingValidationStatus.WARNINGS
        : MappingValidationStatus.VALID;

    return {
      marketplaceCode,
      targetCategoryCode,
      mappedFields,
      validationStatus,
      issues,
    };
  }
}
