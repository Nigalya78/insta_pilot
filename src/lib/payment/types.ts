import { PaymentStatus, Prisma } from "@prisma/client";

/**
 * Standard supported payment methods in InstaPilot
 */
export enum PaymentMethod {
  CASH = "CASH",
  UPI = "UPI",
  BANK_TRANSFER = "BANK_TRANSFER",
  CARD = "CARD",
  COD = "COD",
  OTHER = "OTHER",
}

/**
 * Business policies determining how online/prepaid payments interact with stock reservations
 */
export enum PrepaidStockPolicy {
  /**
   * Default: When a prepaid payment arrives, order.paymentStatus becomes PAID,
   * but the order remains PENDING_APPROVAL and stock remains RESERVED.
   * Stock is only committed when the seller explicitly approves the order.
   */
  SELLER_APPROVAL_REQUIRED = "SELLER_APPROVAL_REQUIRED",

  /**
   * Automatic approval: When payment succeeds on a valid order with active reservations,
   * the order is automatically approved and stock is committed.
   */
  AUTO_COMMIT_IF_RESERVED = "AUTO_COMMIT_IF_RESERVED",
}

export interface PaymentSummary {
  orderTotal: Prisma.Decimal;
  totalPaid: Prisma.Decimal;
  totalRefunded: Prisma.Decimal;
  netPaid: Prisma.Decimal;
  outstandingAmount: Prisma.Decimal;
  isFullyPaid: boolean;
  computedStatus: PaymentStatus;
}

export interface PaymentAuditEvent {
  eventType: "CREATED" | "CONFIRMED" | "FAILED" | "REFUNDED" | "STATUS_CHANGED";
  timestamp: string;
  performedBy: string; // userId, "WEBHOOK:<PROVIDER>", or "SYSTEM"
  note?: string | null;
  previousStatus?: PaymentStatus | null;
  newStatus?: PaymentStatus;
  amount?: string;
  metadata?: Record<string, unknown>;
}

export interface WebhookEventPayload {
  provider: string; // e.g. "RAZORPAY_PREP", "CASHFREE_PREP", "MOCK_GATEWAY"
  eventId: string;
  eventType: "payment.success" | "payment.failed" | "refund.processed";
  orderId?: string;
  orderNumber?: string;
  providerPaymentId: string;
  amount: number | string;
  currency?: string;
  paymentMethod?: string;
  transactionReference?: string;
  signature?: string;
  timestamp?: string;
  metadata?: Record<string, unknown>;
}

export interface WebhookProcessResult {
  success: boolean;
  isIdempotentReplay: boolean;
  paymentId?: string;
  orderId?: string;
  orderPaymentStatus?: PaymentStatus;
  reservationActionTaken?: "COMMITTED" | "HELD_PENDING_APPROVAL" | "ALREADY_COMMITTED" | "EXPIRED_FLAGGED" | "NONE";
  message: string;
}

