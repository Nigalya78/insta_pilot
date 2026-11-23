import { z } from "zod";
import { ProductType, ProductStatus } from "@prisma/client";
import { parseVariantOptions, type ParsedCsvRaw } from "./csv-parser";

/**
 * Validated product variant row representation
 */
export interface ParsedProductRow {
  rowNumber: number;
  productName: string;
  description?: string | null;
  category: string;
  brand?: string | null;
  productType: ProductType;
  status: ProductStatus;
  sku: string;
  variantName: string;
  price: string;
  compareAtPrice?: string | null;
  costPrice?: string | null;
  variantOptions: Record<string, string>;
}

export interface CsvRowValidationResult {
  rowNumber: number;
  raw: Record<string, string>;
  data?: ParsedProductRow;
  isValid: boolean;
  errors: string[];
}

export interface CsvValidationSummary {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  productsCount: number;
  rows: CsvRowValidationResult[];
  canImport: boolean;
  missingRequiredHeaders?: string[];
}

/**
 * Normalizes category names to standard supported categories
 */
export function normalizeCategory(rawCat: string | undefined | null): string {
  if (!rawCat || !rawCat.trim()) return "OTHER";
  const normalized = rawCat.trim().toUpperCase();

  switch (normalized) {
    case "CLOTHING":
    case "CLOTHES":
    case "APPAREL":
    case "FASHION":
      return "CLOTHING";
    case "JEWELLERY":
    case "JEWELRY":
    case "ACCESSORIES":
      return "JEWELLERY";
    case "FOOD":
    case "FOOD & SNACKS":
    case "SNACKS":
    case "BAKERY":
    case "BEVERAGES":
      return "FOOD";
    case "BEAUTY":
    case "SKINCARE":
    case "COSMETICS":
    case "MAKEUP":
      return "BEAUTY";
    case "OTHER":
      return "OTHER";
    default:
      return normalized;
  }
}

/**
 * Normalizes product type enum
 */
export function normalizeProductType(rawType: string | undefined | null): ProductType {
  if (!rawType || !rawType.trim()) return ProductType.STANDARD;
  const upper = rawType.trim().toUpperCase().replace(/[-\s]+/g, "_");
  if (upper === "VARIANT" || upper === "VARIANTS") return ProductType.VARIANT;
  if (upper === "MADE_TO_ORDER" || upper === "MADETOORDER" || upper === "CUSTOM")
    return ProductType.MADE_TO_ORDER;
  return ProductType.STANDARD;
}

/**
 * Zod schema for individual row validation
 */
const rowSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(1, "Product name is required")
    .max(255, "Product name cannot exceed 255 characters"),
  sku: z
    .string()
    .trim()
    .min(1, "SKU is required")
    .max(100, "SKU cannot exceed 100 characters"),
  category: z.string().trim().min(1, "Category is required"),
  price: z
    .string()
    .trim()
    .min(1, "Price is required")
    .refine((val) => {
      const num = parseFloat(val);
      return !isNaN(num) && num >= 0;
    }, { message: "Price must be a valid non-negative number" }),
  compareAtPrice: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => {
      if (!val || val.trim() === "") return true;
      const num = parseFloat(val);
      return !isNaN(num) && num >= 0;
    }, { message: "Compare-at price must be a valid non-negative number" }),
  costPrice: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => {
      if (!val || val.trim() === "") return true;
      const num = parseFloat(val);
      return !isNaN(num) && num >= 0;
    }, { message: "Cost price must be a valid non-negative number" }),
});

/**
 * Validates parsed raw CSV rows against schema, checks intra-file SKU uniqueness,
 * and checks existing database SKUs for the tenant.
 */
export async function validateProductCsvRows(
  parsedCsv: ParsedCsvRaw,
  existingTenantSkus: Set<string>
): Promise<CsvValidationSummary> {
  const { missingRequiredHeaders, rows } = parsedCsv;

  // If entire required columns are missing
  if (missingRequiredHeaders && missingRequiredHeaders.length > 0) {
    return {
      totalRows: rows.length,
      validCount: 0,
      invalidCount: rows.length,
      productsCount: 0,
      rows: rows.map((r) => ({
        rowNumber: r.rowNumber,
        raw: r.raw,
        isValid: false,
        errors: [`Missing required header(s): ${missingRequiredHeaders.join(", ")}`],
      })),
      canImport: false,
      missingRequiredHeaders,
    };
  }

  const results: CsvRowValidationResult[] = [];
  const seenSkusInFile = new Map<string, number>(); // sku -> first rowNumber
  const validProductNames = new Set<string>();

  for (const rowItem of rows) {
    const raw = rowItem.raw;
    const rowNumber = rowItem.rowNumber;
    const errors: string[] = [];

    const zodResult = rowSchema.safeParse({
      productName: raw.productName,
      sku: raw.sku,
      category: raw.category,
      price: raw.price,
      compareAtPrice: raw.compareAtPrice,
      costPrice: raw.costPrice,
    });

    if (!zodResult.success) {
      for (const issue of zodResult.error.issues) {
        errors.push(issue.message);
      }
    }

    const sku = raw.sku?.trim() || "";

    // Intra-file duplicate SKU check
    if (sku) {
      const normalizedSku = sku.toLowerCase();
      if (seenSkusInFile.has(normalizedSku)) {
        const prevRow = seenSkusInFile.get(normalizedSku);
        errors.push(`Duplicate SKU '${sku}' in file (already used on row ${prevRow})`);
      } else {
        seenSkusInFile.set(normalizedSku, rowNumber);
      }

      // Database duplicate SKU check
      if (existingTenantSkus.has(normalizedSku)) {
        errors.push(`SKU '${sku}' already exists in your workspace`);
      }
    }

    if (errors.length > 0) {
      results.push({
        rowNumber,
        raw,
        isValid: false,
        errors,
      });
    } else {
      const productName = raw.productName.trim();
      validProductNames.add(productName.toLowerCase());

      const data: ParsedProductRow = {
        rowNumber,
        productName,
        description: raw.description?.trim() || null,
        category: normalizeCategory(raw.category),
        brand: raw.brand?.trim() || null,
        productType: normalizeProductType(raw.productType),
        status: ProductStatus.DRAFT, // Default to DRAFT for safe import
        sku: raw.sku.trim(),
        variantName: raw.variantName?.trim() || "Default",
        price: parseFloat(raw.price.trim()).toFixed(2),
        compareAtPrice:
          raw.compareAtPrice && raw.compareAtPrice.trim() !== ""
            ? parseFloat(raw.compareAtPrice.trim()).toFixed(2)
            : null,
        costPrice:
          raw.costPrice && raw.costPrice.trim() !== ""
            ? parseFloat(raw.costPrice.trim()).toFixed(2)
            : null,
        variantOptions: parseVariantOptions(raw.variantOptions),
      };

      results.push({
        rowNumber,
        raw,
        data,
        isValid: true,
        errors: [],
      });
    }
  }

  const validCount = results.filter((r) => r.isValid).length;
  const invalidCount = results.length - validCount;

  return {
    totalRows: results.length,
    validCount,
    invalidCount,
    productsCount: validProductNames.size,
    rows: results,
    canImport: validCount > 0,
  };
}

