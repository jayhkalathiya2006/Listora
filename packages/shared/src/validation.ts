import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid 6-digit HEX code (e.g. #2563EB)');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: passwordSchema,
  phone: z.string().trim().max(30).optional(),
});

export const signInSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const productVariantSchema = z.object({
  variantSku: z.string().trim().min(1).max(100),
  size: z.string().trim().max(60).optional().nullable(),
  color: z.string().trim().max(60).optional().nullable(),
  priceOverride: z.number().nonnegative().optional().nullable(),
  stockQuantity: z.number().int().min(0).default(0),
});

export const createProductSchema = z.object({
  title: z.string().trim().min(2).max(255),
  description: z.string().trim().min(1),
  sku: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(120),
  subcategory: z.string().trim().max(120).optional().nullable(),
  price: z.number().nonnegative(),
  currency: z.string().trim().length(3).default('INR'),
  stockQuantity: z.number().int().min(0).default(0),
  attributes: z.record(z.unknown()).default({}),
  variants: z.array(productVariantSchema).optional().default([]),
});
