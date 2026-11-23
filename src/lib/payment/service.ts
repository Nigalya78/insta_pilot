import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { PaymentStatus, TenantRole, Prisma } from "@prisma/client";
import {
  recordManualPaymentSchema,
  recordRefundSchema,
  updatePaymentStatusSchema,
} from "./validation";
import {
  type PaymentSummary,
  type PaymentAuditEvent,
} from "./types";

export { PaymentMethod } from "./types";
export type {
  RecordManualPaymentInput,
  RecordRefundInput,
  UpdatePaymentStatusInput,
} from "./validation";

export class PaymentNotFoundError extends Error {
  constructor(message: string = "Payment not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "PaymentNotFoundError";
  }
}

export class PaymentValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = "PaymentValidationError";
  }
}

export class PaymentConflictError extends Error {
  constructor(message: string, public statusCode: number = 409) {
    super(message);
    this.name = "PaymentConflictError";
  }
}

const WRITE_ROLES: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT];
const ADMIN_ROLES: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN];
const READ_ROLES: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT, TenantRole.VIEWER];

/**
 * TASK 4: Safe Decimal Payment Calculation
 * Calculates exact total paid, total refunded, net paid, and outstanding balance.
 * Determines the resulting PaymentStatus independently from OrderStatus.
 */
export function calculateOrderPaymentSummary(
  orderTotal: Prisma.Decimal,
  payments: Array<{
    amount: Prisma.Decimal;
    status: PaymentStatus;
    metadata?: unknown;
  }>
): PaymentSummary {
  let totalPaid = new Prisma.Decimal(0);
  let totalRefunded = new Prisma.Decimal(0);
  let hasFailedPayment = false;

  for (const p of payments) {
    const meta = (p.metadata as Record<string, unknown>) || {};
    const isRefund = meta.isRefund === true;

    if (isRefund) {
      if (p.status === PaymentStatus.PAID || p.status === PaymentStatus.REFUNDED) {
        totalRefunded = totalRefunded.add(p.amount);
      }
    } else {
      if (p.status === PaymentStatus.PAID) {
        totalPaid = totalPaid.add(p.amount);
      } else if (p.status === PaymentStatus.FAILED) {
        hasFailedPayment = true;
      }

      // Check if this payment had partial refunds tracked in metadata
      if (meta.refundedAmount && typeof meta.refundedAmount === "string") {
        totalRefunded = totalRefunded.add(new Prisma.Decimal(meta.refundedAmount));
      }
    }
  }

  // Net Paid = Total Paid - Total Refunded
  let netPaid = totalPaid.sub(totalRefunded);
  if (netPaid.isNegative()) {
    netPaid = new Prisma.Decimal(0);
  }

  // Outstanding Amount = max(0, orderTotal - netPaid)
  let outstandingAmount = orderTotal.sub(netPaid);
  if (outstandingAmount.isNegative()) {
    outstandingAmount = new Prisma.Decimal(0);
  }

  const isFullyPaid = netPaid.greaterThanOrEqualTo(orderTotal) && orderTotal.greaterThan(0);

  // Compute overall PaymentStatus
  let computedStatus: PaymentStatus = PaymentStatus.UNPAID;

  if (totalPaid.isZero() && totalRefunded.isZero()) {
    computedStatus = hasFailedPayment ? PaymentStatus.FAILED : PaymentStatus.UNPAID;
  } else if (totalRefunded.greaterThan(0)) {
    if (netPaid.isZero() || netPaid.lessThanOrEqualTo(0)) {
      computedStatus = PaymentStatus.REFUNDED;
    } else {
      computedStatus = PaymentStatus.PARTIALLY_REFUNDED;
    }
  } else if (isFullyPaid) {
    computedStatus = PaymentStatus.PAID;
  } else if (netPaid.greaterThan(0) && netPaid.lessThan(orderTotal)) {
    // Partially paid before full settlement
    computedStatus = PaymentStatus.PENDING;
  }

  return {
    orderTotal,
    totalPaid,
    totalRefunded,
    netPaid,
    outstandingAmount,
    isFullyPaid,
    computedStatus,
  };
}

/**
 * TASK 3: Manual Payment Recording
 * Allows authorized sellers to record cash, UPI, bank transfer, or card payments.
 * Supports partial payments and enforces overpayment protection.
 */
export async function recordManualPayment(
  userId: string,
  tenantSlug: string,
  orderId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = recordManualPaymentSchema.parse(input);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      payments: true,
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new PaymentNotFoundError("Order not found in this workspace");
  }

  const currentSummary = calculateOrderPaymentSummary(order.totalAmount, order.payments);
  const paymentAmountDecimal = new Prisma.Decimal(validated.amount);

  // Overpayment protection
  if (
    paymentAmountDecimal.greaterThan(currentSummary.outstandingAmount) &&
    !validated.allowOverpayment
  ) {
    throw new PaymentValidationError(
      `Payment amount (₹${paymentAmountDecimal.toFixed(2)}) exceeds outstanding order balance (₹${currentSummary.outstandingAmount.toFixed(2)}). Set allowOverpayment=true to authorize overpayment.`
    );
  }

  const timestamp = new Date().toISOString();
  const initialTimeline: PaymentAuditEvent[] = [
    {
      eventType: "CREATED",
      timestamp,
      performedBy: userId,
      amount: validated.amount,
      note: "Manual payment record initiated",
    },
    {
      eventType: "CONFIRMED",
      timestamp,
      performedBy: userId,
      amount: validated.amount,
      newStatus: PaymentStatus.PAID,
      note: validated.note || `Payment verified via ${validated.paymentMethod}`,
    },
  ];

  return await prisma.$transaction(async (tx) => {
    // 1. Create the payment record
    const createdPayment = await tx.orderPayment.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        provider: "MANUAL",
        providerPaymentId: `MANUAL-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        amount: paymentAmountDecimal,
        currency: order.currency,
        status: PaymentStatus.PAID,
        paymentMethod: validated.paymentMethod,
        transactionReference: validated.transactionReference || null,
        paidAt: validated.paidAt || new Date(),
        metadata: {
          recordedBy: userId,
          note: validated.note || null,
          timeline: initialTimeline,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    // 2. Fetch all payments including newly created to calculate new order status
    const allPayments = await tx.orderPayment.findMany({
      where: { orderId: order.id, tenantId: context.tenantId },
    });

    const newSummary = calculateOrderPaymentSummary(order.totalAmount, allPayments);

    // 3. Update order payment status
    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: newSummary.computedStatus,
      },
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        totalAmount: true,
      },
    });

    return {
      payment: createdPayment,
      summary: newSummary,
      order: updatedOrder,
    };
  });
}

/**
 * TASK 4 & 5: Record Refund with Audit Trail
 * Deducts refunded amount from order payments and records audit history.
 */
export async function recordRefund(
  userId: string,
  tenantSlug: string,
  orderId: string,
  paymentId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, ADMIN_ROLES);
  const validated = recordRefundSchema.parse(input);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      payments: true,
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new PaymentNotFoundError("Order not found in this workspace");
  }

  const targetPayment = order.payments.find((p) => p.id === paymentId);
  if (!targetPayment) {
    throw new PaymentNotFoundError("Payment not found on this order");
  }

  if (targetPayment.status !== PaymentStatus.PAID && targetPayment.status !== PaymentStatus.PARTIALLY_REFUNDED) {
    throw new PaymentValidationError(`Cannot refund a payment with status '${targetPayment.status}'. Must be PAID.`);
  }

  const currentSummary = calculateOrderPaymentSummary(order.totalAmount, order.payments);
  const refundAmountDecimal = new Prisma.Decimal(validated.amount);

  if (refundAmountDecimal.greaterThan(currentSummary.netPaid)) {
    throw new PaymentValidationError(
      `Refund amount (₹${refundAmountDecimal.toFixed(2)}) cannot exceed total net paid amount (₹${currentSummary.netPaid.toFixed(2)}).`
    );
  }

  const timestamp = new Date().toISOString();
  const refundTimeline: PaymentAuditEvent[] = [
    {
      eventType: "REFUNDED",
      timestamp,
      performedBy: userId,
      amount: validated.amount,
      note: validated.reason,
      metadata: {
        refundReference: validated.refundReference || null,
        targetPaymentId: paymentId,
      },
    },
  ];

  return await prisma.$transaction(async (tx) => {
    // 1. Create a distinct refund payment record
    const refundRecord = await tx.orderPayment.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        provider: "MANUAL_REFUND",
        providerPaymentId: `REFUND-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        amount: refundAmountDecimal,
        currency: order.currency,
        status: PaymentStatus.REFUNDED,
        paymentMethod: targetPayment.paymentMethod,
        transactionReference: validated.refundReference || targetPayment.transactionReference,
        paidAt: new Date(),
        metadata: {
          isRefund: true,
          refundedBy: userId,
          originalPaymentId: paymentId,
          reason: validated.reason,
          timeline: refundTimeline,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    // 2. Fetch all payments to re-compute overall order status
    const allPayments = await tx.orderPayment.findMany({
      where: { orderId: order.id, tenantId: context.tenantId },
    });

    const newSummary = calculateOrderPaymentSummary(order.totalAmount, allPayments);

    // 3. Update Order Payment Status
    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: newSummary.computedStatus,
      },
    });

    return {
      refund: refundRecord,
      summary: newSummary,
    };
  });
}

/**
 * TASK 1: Retrieve Order Payments and Summary
 */
export async function getOrderPayments(
  userId: string,
  tenantSlug: string,
  orderId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, READ_ROLES);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new PaymentNotFoundError("Order not found in this workspace");
  }

  const summary = calculateOrderPaymentSummary(order.totalAmount, order.payments);

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    summary,
    payments: order.payments,
  };
}

/**
 * TASK 5: Update Payment Status with Immutable Audit Trail
 */
export async function updatePaymentStatus(
  userId: string,
  tenantSlug: string,
  orderId: string,
  paymentId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = updatePaymentStatusSchema.parse(input);

  const payment = await prisma.orderPayment.findUnique({
    where: { id: paymentId },
    include: { order: true },
  });

  if (
    !payment ||
    payment.orderId !== orderId ||
    payment.tenantId !== context.tenantId
  ) {
    throw new PaymentNotFoundError();
  }

  const previousStatus = payment.status;
  const currentMetadata = (payment.metadata as Record<string, unknown>) || {};
  const existingTimeline: PaymentAuditEvent[] = Array.isArray(currentMetadata.timeline)
    ? (currentMetadata.timeline as unknown as PaymentAuditEvent[])
    : [];

  const auditEvent: PaymentAuditEvent = {
    eventType: "STATUS_CHANGED",
    timestamp: new Date().toISOString(),
    performedBy: userId,
    previousStatus,
    newStatus: validated.status,
    note: validated.note || null,
  };

  const updatedTimeline = [...existingTimeline, auditEvent];

  return await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.orderPayment.update({
      where: { id: paymentId },
      data: {
        status: validated.status,
        transactionReference: validated.transactionReference || payment.transactionReference,
        metadata: {
          ...currentMetadata,
          timeline: updatedTimeline,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    const allPayments = await tx.orderPayment.findMany({
      where: { orderId, tenantId: context.tenantId },
    });

    const newSummary = calculateOrderPaymentSummary(payment.order.totalAmount, allPayments);

    await tx.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: newSummary.computedStatus,
      },
    });

    return {
      payment: updatedPayment,
      summary: newSummary,
    };
  });
}
