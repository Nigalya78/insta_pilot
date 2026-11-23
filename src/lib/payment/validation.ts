import { z } from "zod";
import { PaymentStatus } from "@prisma/client";
import { PaymentMethod, PrepaidStockPolicy } from "./types";

const decimalRegex = /^\d+(\.\d{1,2})?$/;

/**
 * Validates manual payment recording input
 */
export const recordManualPaymentSchema = z.object({
  amount: z
    .union([
      z.number().positive("Payment amount must be greater than 0"),
      z.string().trim().regex(decimalRegex, "Invalid payment amount format. Example: 499.00"),
    ])
    .transform((val) => (typeof val === "number" ? val.toFixed(2) : val)),
  paymentMethod: z
    .nativeEnum(PaymentMethod, {
      message: "Invalid payment method. Supported: CASH, UPI, BANK_TRANSFER, CARD, COD, OTHER",
    })
    .default(PaymentMethod.CASH),
  transactionReference: z.string().trim().max(100).optional().nullable(),
  paidAt: z.coerce.date().optional(),
  note: z.string().trim().max(500).optional().nullable(),
  allowOverpayment: z.boolean().optional().default(false),
});

export type RecordManualPaymentInput = z.infer<typeof recordManualPaymentSchema>;

/**
 * Validates refund recording input
 */
export const recordRefundSchema = z.object({
  amount: z
    .union([
      z.number().positive("Refund amount must be greater than 0"),
      z.string().trim().regex(decimalRegex, "Invalid refund amount format. Example: 250.00"),
    ])
    .transform((val) => (typeof val === "number" ? val.toFixed(2) : val)),
  reason: z.string().trim().min(1, "Refund reason is required").max(500),
  refundReference: z.string().trim().max(100).optional().nullable(),
});

export type RecordRefundInput = z.infer<typeof recordRefundSchema>;

/**
 * Validates manual payment status update
 */
export const updatePaymentStatusSchema = z.object({
  status: z.nativeEnum(PaymentStatus, {
    message: "Invalid payment status",
  }),
  note: z.string().trim().max(500).optional().nullable(),
  transactionReference: z.string().trim().max(100).optional().nullable(),
});

export type UpdatePaymentStatusInput = z.infer<typeof updatePaymentStatusSchema>;

/**
 * Validates webhook event payload for future payment gateway integrations
 */
export const webhookEventSchema = z.object({
  provider: z.string().trim().min(1, "Provider name is required"),
  eventId: z.string().trim().min(1, "Unique eventId is required for idempotency"),
  eventType: z.enum(["payment.success", "payment.failed", "refund.processed"]),
  providerPaymentId: z.string().trim().min(1, "Provider payment ID is required"),
  amount: z
    .union([
      z.number().positive(),
      z.string().trim().regex(decimalRegex),
    ])
    .transform((val) => (typeof val === "number" ? val.toFixed(2) : val)),
  currency: z.string().trim().max(10).default("INR"),
  paymentMethod: z.string().trim().optional(),
  transactionReference: z.string().trim().optional().nullable(),
  orderId: z.string().trim().optional(),
  orderNumber: z.string().trim().optional(),
  signature: z.string().trim().optional(),
  timestamp: z.string().trim().optional(),
  policy: z.nativeEnum(PrepaidStockPolicy).optional().default(PrepaidStockPolicy.SELLER_APPROVAL_REQUIRED),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type WebhookEventInput = z.infer<typeof webhookEventSchema>;
