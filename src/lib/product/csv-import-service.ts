import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, ProductStatus, ProductType, Prisma } from "@prisma/client";
import { parseProductCsv } from "./csv-parser";
import {
  validateProductCsvRows,
  type CsvValidationSummary,
  type ParsedProductRow,
} from "./csv-validation";
import { generateUniqueSlug } from "./service";

export interface ExecuteImportOptions {
  defaultStatus?: ProductStatus;
  batchSize?: number;
}

export interface CsvImportResult {
  success: boolean;
  totalRows: number;
  importedProducts: number;
  importedVariants: number;
  failedRows: number;
  errors: string[];
}

/**
 * Step 2 & 3: Parse and preview CSV import for the target workspace
 * Enforces tenant security and checks duplicate SKUs in CSV and database.
 */
export async function previewProductCsvImport(
  userId: string,
  tenantSlug: string,
  csvContent: string
): Promise<CsvValidationSummary> {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const parsed = parseProductCsv(csvContent);

  // Extract all candidate SKUs to check against the tenant's database
  const candidateSkus = parsed.rows
    .map((r) => r.raw.sku?.trim())
    .filter((s): s is string => Boolean(s && s.length > 0));

  const existingTenantSkus = new Set<string>();

  if (candidateSkus.length > 0) {
    const existingVariants = await prisma.productVariant.findMany({
      where: {
        tenantId: context.tenantId,
        sku: { in: candidateSkus },
      },
      select: {
        sku: true,
      },
    });

    for (const v of existingVariants) {
      existingTenantSkus.add(v.sku.toLowerCase());
    }
  }

  return validateProductCsvRows(parsed, existingTenantSkus);
}

/**
 * Step 5 & 6: Execute confirmed import with safe batch transactions
 * Strictly associates all records with active verified tenant.
 */
export async function executeProductCsvImport(
  userId: string,
  tenantSlug: string,
  rowsToImport: ParsedProductRow[],
  options?: ExecuteImportOptions
): Promise<CsvImportResult> {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  if (!rowsToImport || rowsToImport.length === 0) {
    return {
      success: true,
      totalRows: 0,
      importedProducts: 0,
      importedVariants: 0,
      failedRows: 0,
      errors: [],
    };
  }

  const defaultStatus = options?.defaultStatus || ProductStatus.ACTIVE;
  const batchSize = Math.max(1, Math.min(options?.batchSize || 25, 50));

  // Group valid rows by product name (case-insensitive)
  interface ProductGroup {
    productName: string;
    description?: string | null;
    category: string;
    brand?: string | null;
    productType: ProductType;
    variants: ParsedProductRow[];
  }

  const productGroupsMap = new Map<string, ProductGroup>();

  for (const row of rowsToImport) {
    const key = row.productName.trim().toLowerCase();
    const existing = productGroupsMap.get(key);

    if (!existing) {
      productGroupsMap.set(key, {
        productName: row.productName.trim(),
        description: row.description,
        category: row.category,
        brand: row.brand,
        productType: row.productType,
        variants: [row],
      });
    } else {
      existing.variants.push(row);
      // If multiple variants belong to this product, ensure productType is VARIANT
      if (existing.variants.length > 1) {
        existing.productType = ProductType.VARIANT;
      }
      // If description/brand was missing in first row, supplement from subsequent row
      if (!existing.description && row.description) {
        existing.description = row.description;
      }
      if (!existing.brand && row.brand) {
        existing.brand = row.brand;
      }
    }
  }

  const productGroups = Array.from(productGroupsMap.values());
  let importedProducts = 0;
  let importedVariants = 0;
  let failedRows = 0;
  const errors: string[] = [];

  // Process product groups in chunks using safe database transactions
  for (let i = 0; i < productGroups.length; i += batchSize) {
    const chunk = productGroups.slice(i, i + batchSize);

    try {
      await prisma.$transaction(
        async (tx) => {
          for (const group of chunk) {
            // Re-verify SKUs inside transaction to prevent race condition duplicates
            const skus = group.variants.map((v) => v.sku);
            const duplicates = await tx.productVariant.findMany({
              where: {
                tenantId: context.tenantId,
                sku: { in: skus },
              },
              select: { sku: true },
            });

            if (duplicates.length > 0) {
              const dupNames = duplicates.map((d) => d.sku).join(", ");
              throw new Error(`SKU(s) already exist in workspace: ${dupNames}`);
            }

            // Generate unique slug for this product
            const slug = await generateUniqueSlug(
              context.tenantId,
              group.productName
            );

            // Create Product
            const createdProduct = await tx.product.create({
              data: {
                tenantId: context.tenantId,
                name: group.productName,
                slug,
                description: group.description ?? null,
                category: group.category,
                brand: group.brand ?? null,
                productType:
                  group.variants.length > 1
                    ? ProductType.VARIANT
                    : group.productType,
                status: defaultStatus,
                attributes: {},
              },
            });

            // Create Variants
            for (const v of group.variants) {
              await tx.productVariant.create({
                data: {
                  tenantId: context.tenantId,
                  productId: createdProduct.id,
                  sku: v.sku,
                  variantName: v.variantName,
                  options: v.variantOptions as Prisma.InputJsonValue,
                  price: new Prisma.Decimal(v.price),
                  compareAtPrice: v.compareAtPrice
                    ? new Prisma.Decimal(v.compareAtPrice)
                    : null,
                  costPrice: v.costPrice
                    ? new Prisma.Decimal(v.costPrice)
                    : null,
                  isActive: true,
                },
              });
              importedVariants++;
            }

            importedProducts++;
          }
        },
        {
          timeout: 15000, // 15 second timeout per batch
        }
      );
    } catch (batchErr) {
      console.error("Batch import error:", batchErr);
      const errMsg =
        batchErr instanceof Error
          ? batchErr.message
          : "Unknown error during batch import";
      errors.push(errMsg);

      // Increment failed rows count by variants in this chunk
      for (const group of chunk) {
        failedRows += group.variants.length;
      }
    }
  }

  return {
    success: errors.length === 0,
    totalRows: rowsToImport.length,
    importedProducts,
    importedVariants,
    failedRows,
    errors,
  };
}

