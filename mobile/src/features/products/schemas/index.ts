import { z } from "zod";

const nonNegativePrice = z
  .string()
  .trim()
  .min(1, "Price is required")
  .refine((val) => {
    const n = parseFloat(val);
    return !isNaN(n) && n >= 0;
  }, "Price must be a valid non-negative number");

const optionalNonNegativePrice = z
  .string()
  .trim()
  .optional()
  .refine((val) => {
    if (!val) return true;
    const n = parseFloat(val);
    return !isNaN(n) && n >= 0;
  }, "Must be a valid non-negative number");

export const variantFormSchema = z.object({
  id: z.string().optional(),
  variantName: z.string().trim().min(1, "Variant name is required").max(255),
  sku: z.string().trim().min(1, "SKU is required").max(100),
  price: nonNegativePrice,
  compareAtPrice: optionalNonNegativePrice,
  costPrice: optionalNonNegativePrice,
  optionKey: z.string().trim().max(50).optional(),
  optionValue: z.string().trim().max(100).optional(),
  trackingMode: z.enum(["TRACK_QUANTITY", "MADE_TO_ORDER", "NOT_TRACKED"]),
  physicalQuantity: z
    .string()
    .trim()
    .refine((val) => {
      if (!val) return true;
      const n = Number(val);
      return Number.isInteger(n) && n >= 0;
    }, "Stock must be a non-negative whole number"),
  lowStockThreshold: z
    .string()
    .trim()
    .refine((val) => {
      if (!val) return true;
      const n = Number(val);
      return Number.isInteger(n) && n >= 0;
    }, "Threshold must be a non-negative whole number"),
});

export const productFormSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(255),
  category: z.string().trim().min(1, "Category is required").max(100),
  description: z.string().max(10000).optional(),
  status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]),
  variants: z.array(variantFormSchema).min(1, "At least one variant is required"),
});

export type VariantFormValues = z.infer<typeof variantFormSchema>;
export type ProductFormValues = z.infer<typeof productFormSchema>;
