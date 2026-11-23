import { z } from "zod";
import { ProductStatus, ProductType } from "@prisma/client";
import { InventoryTrackingMode } from "@/lib/inventory/types";

// Price helper: accepts number or numeric string, validates >= 0
export const priceSchema = z
  .union([z.number(), z.string()])
  .refine((val) => {
    const num = typeof val === "number" ? val : parseFloat(val);
    return !isNaN(num) && num >= 0;
  }, { message: "Price must be a valid non-negative number" })
  .transform((val) => (typeof val === "number" ? val.toString() : val));

export const optionalPriceSchema = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .refine((val) => {
    if (val === undefined || val === null || val === "") return true;
    const num = typeof val === "number" ? val : parseFloat(val);
    return !isNaN(num) && num >= 0;
  }, { message: "Price must be a valid non-negative number or null" })
  .transform((val) => {
    if (val === undefined || val === null || val === "") return null;
    return typeof val === "number" ? val.toString() : val;
  });

/**
 * Inventory Configuration Input Schema
 */
export const inventoryInputSchema = z.object({
  trackingMode: z.nativeEnum(InventoryTrackingMode).default(InventoryTrackingMode.TRACK_QUANTITY),
  physicalQuantity: z.number().int().min(0, "Physical stock cannot be negative").default(0),
  lowStockThreshold: z.number().int().min(0).optional().nullable().default(5),
  allowBackorders: z.boolean().default(false),

  // Made-to-Order Configuration (V1)
  productionDurationDays: z
    .number()
    .int("Production duration must be an integer")
    .min(1, "Production duration must be at least 1 day")
    .max(365, "Production duration cannot exceed 365 days")
    .optional()
    .nullable()
    .default(3),
  preparationBufferDays: z
    .number()
    .int("Preparation buffer must be an integer")
    .min(0, "Preparation buffer cannot be negative")
    .max(180, "Preparation buffer cannot exceed 180 days")
    .optional()
    .nullable()
    .default(0),
  weekendsCountAsWorkingDays: z.boolean().optional().default(false),
  requiresManualApproval: z.boolean().optional().default(false),
  isAcceptingOrders: z.boolean().optional().default(true),
  productionNotes: z.string().trim().max(2000).optional().nullable(),
});

export type InventoryInput = z.infer<typeof inventoryInputSchema>;

/**
 * Product Variant Input Schema
 */
export const productVariantInputSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1, "SKU is required").max(100, "SKU is too long"),
  variantName: z.string().trim().min(1, "Variant name is required").max(255),
  options: z.record(z.string(), z.unknown()).optional().default({}),
  price: priceSchema,
  compareAtPrice: optionalPriceSchema,
  costPrice: optionalPriceSchema,
  barcode: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().default(true),
  inventory: inventoryInputSchema.optional(),
});

/**
 * Product Validation Schemas
 */
export const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(255, "Product name too long"),
  slug: z
    .string()
    .trim()
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase alphanumeric characters and hyphens")
    .optional(),
  description: z.string().max(10000, "Description is too long").optional().nullable(),
  category: z.string().trim().min(1, "Category is required").max(100, "Category too long"),
  brand: z.string().trim().max(100, "Brand name too long").optional().nullable(),
  productType: z.nativeEnum(ProductType).default(ProductType.STANDARD),
  status: z.nativeEnum(ProductStatus).default(ProductStatus.DRAFT),
  attributes: z.record(z.string(), z.unknown()).optional().default({}),

  // Support for multiple variants array
  variants: z.array(productVariantInputSchema).optional(),

  // Optional initial single/default variant setup (legacy/convenience)
  price: optionalPriceSchema,
  compareAtPrice: optionalPriceSchema,
  costPrice: optionalPriceSchema,
  sku: z.string().trim().min(1).max(100).optional().nullable(),
  barcode: z.string().trim().max(100).optional().nullable(),
  variantName: z.string().trim().max(255).optional(),

  // Optional product-level inventory configuration (for products without variants)
  inventory: inventoryInputSchema.optional(),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(1, "Product name cannot be empty").max(255).optional(),
  slug: z
    .string()
    .trim()
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase alphanumeric characters and hyphens")
    .optional(),
  description: z.string().max(10000, "Description is too long").optional().nullable(),
  category: z.string().trim().min(1, "Category cannot be empty").max(100).optional(),
  brand: z.string().trim().max(100).optional().nullable(),
  productType: z.nativeEnum(ProductType).optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  variants: z.array(productVariantInputSchema).optional(),
  inventory: inventoryInputSchema.optional(),
});

/**
 * Product Variant Standalone Validation Schemas
 */
export const createVariantSchema = z.object({
  sku: z.string().trim().min(1, "SKU is required").max(100, "SKU is too long"),
  variantName: z.string().trim().min(1, "Variant name is required").max(255),
  options: z.record(z.string(), z.unknown()).optional().default({}),
  price: priceSchema,
  compareAtPrice: optionalPriceSchema,
  costPrice: optionalPriceSchema,
  barcode: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().default(true),
  inventory: inventoryInputSchema.optional(),
});

export const updateVariantSchema = z.object({
  sku: z.string().trim().min(1, "SKU cannot be empty").max(100).optional(),
  variantName: z.string().trim().min(1, "Variant name cannot be empty").max(255).optional(),
  options: z.record(z.string(), z.unknown()).optional(),
  price: priceSchema.optional(),
  compareAtPrice: optionalPriceSchema,
  costPrice: optionalPriceSchema,
  barcode: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().optional(),
  inventory: inventoryInputSchema.optional(),
});

/**
 * Product Image Metadata Schemas
 */
export const createProductImageSchema = z.object({
  imageUrl: z.string().trim().url("Must be a valid URL"),
  storageKey: z.string().trim().min(1, "Storage key is required").max(500),
  altText: z.string().trim().max(255).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).default(0),
  isPrimary: z.boolean().default(false),
  variantId: z.string().uuid("Variant ID must be a valid UUID").optional().nullable(),
});

/**
 * Query Validation Schema for listing products
 */
export const listProductsQuerySchema = z.object({
  status: z.nativeEnum(ProductStatus).optional(),
  category: z.string().trim().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  excludeArchived: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((val) => val === true || val === "true"),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductVariantInput = z.infer<typeof productVariantInputSchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
export type CreateProductImageInput = z.infer<typeof createProductImageSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
