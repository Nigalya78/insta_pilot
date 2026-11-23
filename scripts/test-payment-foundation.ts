/**
 * InstaPilot Payment Management Foundation Test Suite
 * Tests:
 * 1. Payment Status Management (UNPAID, PENDING, PAID, FAILED, PARTIALLY_REFUNDED, REFUNDED)
 * 2. Supported Payment Methods (CASH, UPI, BANK_TRANSFER, CARD, COD, OTHER)
 * 3. Manual Payment Recording & Overpayment Protection
 * 4. Decimal Arithmetic & Outstanding Balance Calculation
 * 5. Refund Recording (Full & Partial) & Audit Trail Preservation
 * 6. Webhook Event Processing, Idempotency & Signature Verification
 * 7. Reservation Coordination Rules (Prepaid held pending approval, COD non-duplication, Cancelled/Expired guards)
 * 8. Role-Based Access Control (OWNER, ADMIN, AGENT vs VIEWER)
 * 9. Multi-Tenant Isolation
 */

import { PaymentStatus, OrderStatus, ReservationStatus, TenantRole, Prisma } from "@prisma/client";
import {
  calculateOrderPaymentSummary,
  PaymentValidationError,
  PaymentNotFoundError,
} from "../src/lib/payment/service";
import {
  PaymentMethod,
  PrepaidStockPolicy,
  type PaymentAuditEvent,
  type WebhookEventPayload,
} from "../src/lib/payment/types";
import {
  recordManualPaymentSchema,
  recordRefundSchema,
  webhookEventSchema,
} from "../src/lib/payment/validation";
import {
  verifyWebhookSignature,
  WebhookVerificationError,
} from "../src/lib/payment/webhook";
import { TenantAccessDeniedError } from "../src/lib/tenant/context";

async function runPaymentFoundationTests() {
  console.log("==================================================================");
  console.log("       InstaPilot Payment Management Foundation Test Suite        ");
  console.log("==================================================================\n");

  let total = 0;
  let passed = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
      throw new Error(`Test failed: ${testName}`);
    }
  }

  // =========================================================================
  // In-Memory Test State
  // =========================================================================
  interface MockPayment {
    id: string;
    tenantId: string;
    orderId: string;
    provider: string;
    providerPaymentId: string;
    amount: Prisma.Decimal;
    currency: string;
    status: PaymentStatus;
    paymentMethod: string;
    transactionReference: string | null;
    paidAt: Date | null;
    metadata: Record<string, unknown>;
    createdAt: Date;
  }

  interface MockOrder {
    id: string;
    tenantId: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    paymentStatus: PaymentStatus;
    totalAmount: Prisma.Decimal;
    currency: string;
    internalNote: string | null;
    reservations: Array<{
      id: string;
      status: ReservationStatus;
      quantity: number;
      physicalQuantityDecremented: boolean;
    }>;
  }

  const paymentStore: MockPayment[] = [];
  const orderStore: MockOrder[] = [];

  const tenants = {
    alpha: { id: "ten_alpha", slug: "chic-boutique" },
    beta: { id: "ten_beta", slug: "delish-sweets" },
  };

  const users = {
    owner: { id: "usr_owner", role: TenantRole.OWNER },
    admin: { id: "usr_admin", role: TenantRole.ADMIN },
    agent: { id: "usr_agent", role: TenantRole.AGENT },
    viewer: { id: "usr_viewer", role: TenantRole.VIEWER },
    intruder: { id: "usr_intruder", role: null },
  };

  function assertAccess(userRole: TenantRole | null, allowed: TenantRole[]) {
    if (!userRole || !allowed.includes(userRole)) {
      throw new TenantAccessDeniedError("Insufficient permissions: access denied", 403);
    }
  }

  // Simulated Manual Payment Service
  function simulateRecordManualPayment(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    orderId: string,
    input: unknown
  ) {
    assertAccess(user.role, [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT]);
    const validated = recordManualPaymentSchema.parse(input);

    const order = orderStore.find((o) => o.id === orderId && o.tenantId === tenantId);
    if (!order) {
      throw new PaymentNotFoundError("Order not found in this workspace");
    }

    const orderPayments = paymentStore.filter((p) => p.orderId === orderId && p.tenantId === tenantId);
    const currentSummary = calculateOrderPaymentSummary(order.totalAmount, orderPayments);
    const paymentDecimal = new Prisma.Decimal(validated.amount);

    if (paymentDecimal.greaterThan(currentSummary.outstandingAmount) && !validated.allowOverpayment) {
      throw new PaymentValidationError(
        `Payment amount (₹${paymentDecimal}) exceeds outstanding balance (₹${currentSummary.outstandingAmount})`
      );
    }

    const timestamp = new Date().toISOString();
    const newPayment: MockPayment = {
      id: `pay_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      orderId,
      provider: "MANUAL",
      providerPaymentId: `MANUAL-${Date.now()}`,
      amount: paymentDecimal,
      currency: order.currency,
      status: PaymentStatus.PAID,
      paymentMethod: validated.paymentMethod,
      transactionReference: validated.transactionReference || null,
      paidAt: validated.paidAt || new Date(),
      metadata: {
        recordedBy: user.id,
        note: validated.note || null,
        timeline: [
          { eventType: "CREATED", timestamp, performedBy: user.id, amount: validated.amount },
          { eventType: "CONFIRMED", timestamp, performedBy: user.id, amount: validated.amount },
        ],
      },
      createdAt: new Date(),
    };

    paymentStore.push(newPayment);

    const allPayments = paymentStore.filter((p) => p.orderId === orderId && p.tenantId === tenantId);
    const newSummary = calculateOrderPaymentSummary(order.totalAmount, allPayments);
    order.paymentStatus = newSummary.computedStatus;

    return { payment: newPayment, summary: newSummary };
  }

  // Simulated Refund Service
  function simulateRecordRefund(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    orderId: string,
    paymentId: string,
    input: unknown
  ) {
    assertAccess(user.role, [TenantRole.OWNER, TenantRole.ADMIN]);
    const validated = recordRefundSchema.parse(input);

    const order = orderStore.find((o) => o.id === orderId && o.tenantId === tenantId);
    if (!order) throw new PaymentNotFoundError("Order not found");

    const targetPayment = paymentStore.find((p) => p.id === paymentId && p.tenantId === tenantId);
    if (!targetPayment) throw new PaymentNotFoundError("Payment not found");

    const orderPayments = paymentStore.filter((p) => p.orderId === orderId && p.tenantId === tenantId);
    const currentSummary = calculateOrderPaymentSummary(order.totalAmount, orderPayments);
    const refundDecimal = new Prisma.Decimal(validated.amount);

    if (refundDecimal.greaterThan(currentSummary.netPaid)) {
      throw new PaymentValidationError("Refund amount exceeds net paid balance");
    }

    const timestamp = new Date().toISOString();
    const refundPayment: MockPayment = {
      id: `ref_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      orderId,
      provider: "MANUAL_REFUND",
      providerPaymentId: `REFUND-${Date.now()}`,
      amount: refundDecimal,
      currency: order.currency,
      status: PaymentStatus.REFUNDED,
      paymentMethod: targetPayment.paymentMethod,
      transactionReference: validated.refundReference || null,
      paidAt: new Date(),
      metadata: {
        isRefund: true,
        refundedPaymentId: paymentId,
        reason: validated.reason,
        timeline: [
          { eventType: "REFUNDED", timestamp, performedBy: user.id, amount: validated.amount, note: validated.reason },
        ],
      },
      createdAt: new Date(),
    };

    paymentStore.push(refundPayment);

    const allPayments = paymentStore.filter((p) => p.orderId === orderId && p.tenantId === tenantId);
    const newSummary = calculateOrderPaymentSummary(order.totalAmount, allPayments);
    order.paymentStatus = newSummary.computedStatus;

    return { refund: refundPayment, summary: newSummary };
  }

  // Simulated Webhook Processor
  function simulateProcessPaymentWebhook(
    tenantId: string,
    payload: WebhookEventPayload,
    headers: { signature?: string | null; secret?: string | null }
  ) {
    // 1. Signature Check
    if (headers.secret) {
      const isValid = verifyWebhookSignature(JSON.stringify(payload), headers.signature, headers.secret);
      if (!isValid) throw new WebhookVerificationError("Invalid signature");
    }

    // 2. Identify Order
    const order = orderStore.find(
      (o) => (o.id === payload.orderId || o.orderNumber === payload.orderNumber) && o.tenantId === tenantId
    );
    if (!order) throw new Error("Order not found");

    // 3. Idempotency Check
    const targetStatus =
      payload.eventType === "payment.success"
        ? PaymentStatus.PAID
        : payload.eventType === "payment.failed"
        ? PaymentStatus.FAILED
        : PaymentStatus.REFUNDED;

    const existingPayment = paymentStore.find(
      (p) => p.providerPaymentId === payload.providerPaymentId && p.tenantId === tenantId
    );

    if (existingPayment && existingPayment.status === targetStatus) {
      return {
        isIdempotentReplay: true,
        orderPaymentStatus: order.paymentStatus,
        reservationAction: "NONE",
      };
    }

    // 4. Update / Insert Payment
    if (!existingPayment) {
      const newPay: MockPayment = {
        id: `pay_${Math.random().toString(36).substring(2, 9)}`,
        tenantId,
        orderId: order.id,
        provider: payload.provider,
        providerPaymentId: payload.providerPaymentId,
        amount: new Prisma.Decimal(payload.amount),
        currency: payload.currency || "INR",
        status: targetStatus,
        paymentMethod: payload.paymentMethod || "GATEWAY",
        transactionReference: payload.transactionReference || null,
        paidAt: payload.eventType === "payment.success" ? new Date() : null,
        metadata: {
          webhookEventId: payload.eventId,
          timeline: [
            { eventType: "CREATED", timestamp: new Date().toISOString(), performedBy: `WEBHOOK:${payload.provider}` },
            { eventType: payload.eventType === "payment.success" ? "CONFIRMED" : "FAILED", timestamp: new Date().toISOString(), performedBy: `WEBHOOK:${payload.provider}` },
          ],
        },
        createdAt: new Date(),
      };
      paymentStore.push(newPay);
    } else {
      existingPayment.status = targetStatus;
    }

    // 5. Recalculate summary
    const allPayments = paymentStore.filter((p) => p.orderId === order.id && p.tenantId === tenantId);
    const summary = calculateOrderPaymentSummary(order.totalAmount, allPayments);
    order.paymentStatus = summary.computedStatus;

    // 6. Reservation Coordination Rules
    let reservationAction = "NONE";
    if (payload.eventType === "payment.success") {
      if (order.orderStatus === OrderStatus.CANCELLED || order.orderStatus === OrderStatus.REJECTED) {
        reservationAction = "NONE";
        order.internalNote = `[ALERT: Payment received for ${order.orderStatus} order]`;
      } else if (order.orderStatus === OrderStatus.APPROVED) {
        // Already committed during approval (e.g. COD)
        reservationAction = "ALREADY_COMMITTED";
      } else if (order.orderStatus === OrderStatus.PENDING_APPROVAL) {
        const hasExpired = order.reservations.some((r) => r.status === ReservationStatus.EXPIRED);
        if (hasExpired) {
          reservationAction = "EXPIRED_FLAGGED";
          order.internalNote = `[ALERT: Payment received after reservation expired]`;
        } else if (payload.metadata?.policy === PrepaidStockPolicy.AUTO_COMMIT_IF_RESERVED) {
          reservationAction = "COMMITTED";
          for (const r of order.reservations) {
            r.status = ReservationStatus.COMMITTED;
            r.physicalQuantityDecremented = true;
          }
          order.orderStatus = OrderStatus.APPROVED;
        } else {
          // Default: Stock remains safely RESERVED, awaiting explicit seller approval
          reservationAction = "HELD_PENDING_APPROVAL";
        }
      }
    }

    return {
      isIdempotentReplay: false,
      orderPaymentStatus: summary.computedStatus,
      reservationAction,
    };
  }

  // -------------------------------------------------------------------------
  // Scenario 1: Decimal Calculations & Outstanding Amount
  // -------------------------------------------------------------------------
  console.log("--- Scenario 1: Decimal Calculations & Outstanding Balance ---");

  const orderTotal = new Prisma.Decimal("2499.00");
  const initialSummary = calculateOrderPaymentSummary(orderTotal, []);
  assert(initialSummary.outstandingAmount.equals(new Prisma.Decimal("2499.00")), "Initial outstanding amount equals order total");
  assert(initialSummary.totalPaid.isZero(), "Initial total paid is 0");
  assert(initialSummary.computedStatus === PaymentStatus.UNPAID, "Initial status is UNPAID");

  // Partial Payment 1: ₹1000.00
  const partialSummary = calculateOrderPaymentSummary(orderTotal, [
    { amount: new Prisma.Decimal("1000.00"), status: PaymentStatus.PAID },
  ]);
  assert(partialSummary.totalPaid.equals(new Prisma.Decimal("1000.00")), "Partial paid amount is ₹1000.00");
  assert(partialSummary.outstandingAmount.equals(new Prisma.Decimal("1499.00")), "Outstanding balance is ₹1499.00 (2499 - 1000)");
  assert(partialSummary.computedStatus === PaymentStatus.PENDING, "Partially paid status computed as PENDING");
  assert(!partialSummary.isFullyPaid, "isFullyPaid is false on partial payment");

  // Partial Payment 2: ₹1499.00 (Settlement)
  const fullSummary = calculateOrderPaymentSummary(orderTotal, [
    { amount: new Prisma.Decimal("1000.00"), status: PaymentStatus.PAID },
    { amount: new Prisma.Decimal("1499.00"), status: PaymentStatus.PAID },
  ]);
  assert(fullSummary.totalPaid.equals(new Prisma.Decimal("2499.00")), "Total paid exactly equals order total");
  assert(fullSummary.outstandingAmount.isZero(), "Outstanding balance reaches exactly ₹0.00");
  assert(fullSummary.computedStatus === PaymentStatus.PAID, "Fully paid status computed as PAID");
  assert(fullSummary.isFullyPaid, "isFullyPaid is true on full settlement");

  // -------------------------------------------------------------------------
  // Scenario 2: Supported Payment Methods
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 2: Supported Payment Methods ---");

  assert(PaymentMethod.CASH === "CASH", "CASH payment method supported");
  assert(PaymentMethod.UPI === "UPI", "UPI payment method supported");
  assert(PaymentMethod.BANK_TRANSFER === "BANK_TRANSFER", "BANK_TRANSFER payment method supported");
  assert(PaymentMethod.CARD === "CARD", "CARD payment method supported");
  assert(PaymentMethod.COD === "COD", "COD payment method supported");
  assert(PaymentMethod.OTHER === "OTHER", "OTHER payment method supported");

  // -------------------------------------------------------------------------
  // Scenario 3: Manual Payment Recording & Overpayment Protection
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 3: Manual Payment Recording & Overpayment Protection ---");

  const order1: MockOrder = {
    id: "ord_alpha_1",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-001",
    orderStatus: OrderStatus.PENDING_APPROVAL,
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("3000.00"),
    currency: "INR",
    internalNote: null,
    reservations: [{ id: "res_1", status: ReservationStatus.RESERVED, quantity: 2, physicalQuantityDecremented: false }],
  };
  orderStore.push(order1);

  // A. Record Partial UPI Payment of ₹1200 with UTR
  const payment1Res = simulateRecordManualPayment(users.owner, tenants.alpha.id, order1.id, {
    amount: "1200.00",
    paymentMethod: PaymentMethod.UPI,
    transactionReference: "UPI-UTR-987654321012",
    note: "Received via Google Pay",
  });
  assert(payment1Res.payment.amount.equals(new Prisma.Decimal("1200.00")), "Recorded UPI payment of ₹1200.00");
  assert(payment1Res.payment.transactionReference === "UPI-UTR-987654321012", "Captured UPI transaction reference");
  assert(order1.paymentStatus === PaymentStatus.PENDING, "Order payment status updated to PENDING");
  assert(payment1Res.summary.outstandingAmount.equals(new Prisma.Decimal("1800.00")), "Outstanding balance reduced to ₹1800.00");

  // B. Attempt Overpayment without permission: ₹2500 on ₹1800 balance
  let overpaymentBlocked = false;
  try {
    simulateRecordManualPayment(users.owner, tenants.alpha.id, order1.id, {
      amount: "2500.00",
      paymentMethod: PaymentMethod.CASH,
      allowOverpayment: false,
    });
  } catch (err) {
    if (err instanceof PaymentValidationError) {
      overpaymentBlocked = true;
    }
  }
  assert(overpaymentBlocked, "Strictly prevented overpayment exceeding outstanding balance");

  // C. Authorized Overpayment (allowOverpayment: true)
  const overpayRes = simulateRecordManualPayment(users.owner, tenants.alpha.id, order1.id, {
    amount: "2000.00",
    paymentMethod: PaymentMethod.CASH,
    allowOverpayment: true,
  });
  assert(overpayRes.payment.amount.equals(new Prisma.Decimal("2000.00")), "Authorized overpayment accepted");
  assert(order1.paymentStatus === PaymentStatus.PAID, "Order payment status updated to PAID");
  assert(overpayRes.summary.outstandingAmount.isZero(), "Outstanding balance is zero");

  // -------------------------------------------------------------------------
  // Scenario 4: Refund Recording & Audit Trail
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 4: Refund Recording & Audit Trail ---");

  // Partial Refund of ₹500 on order1
  const refundRes = simulateRecordRefund(users.owner, tenants.alpha.id, order1.id, payment1Res.payment.id, {
    amount: "500.00",
    reason: "Damaged item discount refund",
    refundReference: "BANK-REF-998877",
  });
  assert(refundRes.refund.amount.equals(new Prisma.Decimal("500.00")), "Recorded refund of ₹500.00");
  assert(refundRes.summary.totalRefunded.equals(new Prisma.Decimal("500.00")), "Total refunded tracked accurately");
  assert(order1.paymentStatus === PaymentStatus.PARTIALLY_REFUNDED, "Order status transitioned to PARTIALLY_REFUNDED");

  // Verify Audit Timeline on Refund
  const refundTimeline = refundRes.refund.metadata.timeline as PaymentAuditEvent[];
  assert(refundTimeline.some((e) => e.eventType === "REFUNDED"), "Refund audit timeline event captured");

  // Full refund test
  const order2: MockOrder = {
    id: "ord_alpha_2",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-002",
    orderStatus: OrderStatus.PENDING_APPROVAL,
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("1000.00"),
    currency: "INR",
    internalNote: null,
    reservations: [],
  };
  orderStore.push(order2);

  const pay2 = simulateRecordManualPayment(users.owner, tenants.alpha.id, order2.id, {
    amount: "1000.00",
    paymentMethod: PaymentMethod.BANK_TRANSFER,
  });
  assert(order2.paymentStatus === PaymentStatus.PAID, "Order 2 paid in full");

  const fullRefundRes = simulateRecordRefund(users.owner, tenants.alpha.id, order2.id, pay2.payment.id, {
    amount: "1000.00",
    reason: "Order cancelled before dispatch",
  });
  assert(order2.paymentStatus === PaymentStatus.REFUNDED, "Order 2 transitions to REFUNDED status");
  assert(fullRefundRes.summary.netPaid.isZero(), "Net paid is ₹0.00 after full refund");

  // -------------------------------------------------------------------------
  // Scenario 5: Future Webhook Processing & Idempotency
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 5: Future Webhook Processing & Idempotency ---");

  // Schema & Signature Verification
  const validParsed = webhookEventSchema.parse({
    provider: "GATEWAY_MOCK",
    eventId: "evt_schema_check",
    eventType: "payment.success",
    providerPaymentId: "pay_check_01",
    amount: "1500.00",
  });
  assert(validParsed.eventType === "payment.success", "webhookEventSchema validates payload correctly");
  assert(verifyWebhookSignature("{}", "valid_signature", null), "Mock signature verification succeeds in dev/test");
  assert(!verifyWebhookSignature("{}", "invalid_sig", "secret123"), "Rejects forged signature with secret");

  const order3: MockOrder = {
    id: "ord_alpha_3",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-003",
    orderStatus: OrderStatus.PENDING_APPROVAL,
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("1500.00"),
    currency: "INR",
    internalNote: null,
    reservations: [{ id: "res_3", status: ReservationStatus.RESERVED, quantity: 1, physicalQuantityDecremented: false }],
  };
  orderStore.push(order3);

  // First Webhook: payment.success
  const webhookResult1 = simulateProcessPaymentWebhook(
    tenants.alpha.id,
    {
      provider: "GATEWAY_MOCK",
      eventId: "evt_101",
      eventType: "payment.success",
      orderId: order3.id,
      providerPaymentId: "pay_gw_101",
      amount: "1500.00",
      transactionReference: "TXN-998811",
    },
    { signature: "valid_signature" }
  );
  assert(!webhookResult1.isIdempotentReplay, "First webhook delivery is processed");
  assert(webhookResult1.orderPaymentStatus === PaymentStatus.PAID, "Order payment status updated to PAID via webhook");

  // Duplicate Webhook: Replay of same event
  const webhookResultReplay = simulateProcessPaymentWebhook(
    tenants.alpha.id,
    {
      provider: "GATEWAY_MOCK",
      eventId: "evt_101",
      eventType: "payment.success",
      orderId: order3.id,
      providerPaymentId: "pay_gw_101",
      amount: "1500.00",
      transactionReference: "TXN-998811",
    },
    { signature: "valid_signature" }
  );
  assert(webhookResultReplay.isIdempotentReplay, "Recognized duplicate webhook event as idempotent replay");

  // -------------------------------------------------------------------------
  // Scenario 6: Reservation Coordination & Policy Rules
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 6: Reservation Coordination & Business Policy Rules ---");

  // Rule A: Default Policy (SELLER_APPROVAL_REQUIRED)
  // Stock must remain RESERVED, not committed simply because payment succeeded
  assert(
    webhookResult1.reservationAction === "HELD_PENDING_APPROVAL",
    "Prepaid payment preserves stock as RESERVED, awaiting explicit seller approval"
  );
  assert(order3.orderStatus === OrderStatus.PENDING_APPROVAL, "Order remains in PENDING_APPROVAL status");
  assert(!order3.reservations[0].physicalQuantityDecremented, "Physical quantity NOT decremented before seller approval");

  // Rule B: Policy AUTO_COMMIT_IF_RESERVED
  const order4: MockOrder = {
    id: "ord_alpha_4",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-004",
    orderStatus: OrderStatus.PENDING_APPROVAL,
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("800.00"),
    currency: "INR",
    internalNote: null,
    reservations: [{ id: "res_4", status: ReservationStatus.RESERVED, quantity: 1, physicalQuantityDecremented: false }],
  };
  orderStore.push(order4);

  const autoCommitResult = simulateProcessPaymentWebhook(
    tenants.alpha.id,
    {
      provider: "GATEWAY_MOCK",
      eventId: "evt_102",
      eventType: "payment.success",
      orderId: order4.id,
      providerPaymentId: "pay_gw_102",
      amount: "800.00",
      metadata: { policy: PrepaidStockPolicy.AUTO_COMMIT_IF_RESERVED },
    },
    { signature: "valid_signature" }
  );
  assert(autoCommitResult.reservationAction === "COMMITTED", "Auto-commit policy commits reservations upon payment");
  assert(order4.orderStatus === OrderStatus.APPROVED, "Order transitioned to APPROVED");
  assert(order4.reservations[0].status === ReservationStatus.COMMITTED, "Reservation status updated to COMMITTED");

  // Rule C: COD Order already APPROVED - payment arrival must NOT double-commit
  const orderCOD: MockOrder = {
    id: "ord_alpha_cod",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-COD",
    orderStatus: OrderStatus.APPROVED, // already approved
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("1200.00"),
    currency: "INR",
    internalNote: null,
    reservations: [{ id: "res_cod", status: ReservationStatus.COMMITTED, quantity: 1, physicalQuantityDecremented: true }],
  };
  orderStore.push(orderCOD);

  const codPaymentResult = simulateProcessPaymentWebhook(
    tenants.alpha.id,
    {
      provider: "DELIVERY_COD",
      eventId: "evt_103",
      eventType: "payment.success",
      orderId: orderCOD.id,
      providerPaymentId: "pay_cod_103",
      amount: "1200.00",
    },
    { signature: "valid_signature" }
  );
  assert(codPaymentResult.reservationAction === "ALREADY_COMMITTED", "Payment for COD does NOT double-commit inventory");

  // Rule D: Cancelled Order - payment received must NOT resurrect or commit stock
  const orderCancelled: MockOrder = {
    id: "ord_alpha_cancel",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-CAN",
    orderStatus: OrderStatus.CANCELLED,
    paymentStatus: PaymentStatus.UNPAID,
    totalAmount: new Prisma.Decimal("999.00"),
    currency: "INR",
    internalNote: null,
    reservations: [{ id: "res_can", status: ReservationStatus.RELEASED, quantity: 1, physicalQuantityDecremented: false }],
  };
  orderStore.push(orderCancelled);

  const cancelPayResult = simulateProcessPaymentWebhook(
    tenants.alpha.id,
    {
      provider: "GATEWAY_MOCK",
      eventId: "evt_104",
      eventType: "payment.success",
      orderId: orderCancelled.id,
      providerPaymentId: "pay_can_104",
      amount: "999.00",
    },
    { signature: "valid_signature" }
  );
  assert(cancelPayResult.reservationAction === "NONE", "Payment on cancelled order leaves reservations untouched");
  assert(orderCancelled.internalNote?.includes("ALERT") ?? false, "Cancelled order flagged with internal note alert for seller");

  // -------------------------------------------------------------------------
  // Scenario 7: Role-Based Access Control (RBAC)
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 7: Role-Based Access Control (RBAC) ---");

  // AGENT can record manual payment
  const agentPay = simulateRecordManualPayment(users.agent, tenants.alpha.id, order2.id, {
    amount: "100.00",
    paymentMethod: PaymentMethod.CASH,
    allowOverpayment: true,
  });
  assert(agentPay.payment.paymentMethod === PaymentMethod.CASH, "AGENT can record manual payment");

  // AGENT is blocked from recording refund (restricted to OWNER/ADMIN)
  let agentRefundBlocked = false;
  try {
    simulateRecordRefund(users.agent, tenants.alpha.id, order2.id, agentPay.payment.id, {
      amount: "50.00",
      reason: "Agent not allowed",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      agentRefundBlocked = true;
    }
  }
  assert(agentRefundBlocked, "AGENT blocked from issuing refund with 403 TenantAccessDeniedError");

  // VIEWER is blocked from recording payment
  let viewerPayBlocked = false;
  try {
    simulateRecordManualPayment(users.viewer, tenants.alpha.id, order2.id, {
      amount: "50.00",
      paymentMethod: PaymentMethod.CASH,
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      viewerPayBlocked = true;
    }
  }
  assert(viewerPayBlocked, "VIEWER blocked from recording payment with 403 TenantAccessDeniedError");

  // -------------------------------------------------------------------------
  // Scenario 8: Multi-Tenant Boundary Isolation
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 8: Multi-Tenant Boundary Isolation ---");

  // User from Workspace Beta cannot record payment on Workspace Alpha order
  let crossTenantBlocked = false;
  try {
    simulateRecordManualPayment(users.owner, tenants.beta.id, order1.id, {
      amount: "100.00",
      paymentMethod: PaymentMethod.CASH,
    });
  } catch (err) {
    if (err instanceof PaymentNotFoundError) {
      crossTenantBlocked = true;
    }
  }
  assert(crossTenantBlocked, "Cross-tenant payment recording strictly rejected with PaymentNotFoundError");

  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
  console.log("==================================================================\n");
}

runPaymentFoundationTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
