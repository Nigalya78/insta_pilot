import { z } from "zod";

export const stockAdjustmentFormSchema = z.object({
  adjustmentType: z.enum(["ADD", "REMOVE", "CORRECTION", "DAMAGED", "RETURN"]),
  quantity: z
    .string()
    .trim()
    .min(1, "Quantity is required")
    .refine((val) => {
      const n = Number(val);
      return Number.isInteger(n) && n >= 0;
    }, "Quantity must be a non-negative whole number"),
  reason: z
    .string()
    .trim()
    .min(1, "Reason is required for audit trail")
    .max(1000, "Reason is too long"),
});

export type StockAdjustmentFormValues = z.infer<typeof stockAdjustmentFormSchema>;
