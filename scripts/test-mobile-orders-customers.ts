/**
 * Prompt 59 - InstaPilot Mobile Orders & Customers Management Verification Suite
 *
 * Tests:
 * 1. Order lifecycle transitions (isTransitionAllowed, getAllowedTransitions, terminal states)
 * 2. Manual order creation & pricing preview Zod validation (createOrderSchema, previewOrderPricingSchema, deliveryAddressSchema)
 * 3. Payment & refund Zod validation (recordManualPaymentSchema, recordRefundSchema)
 * 4. RBAC permission matrix (OWNER/ADMIN vs AGENT vs VIEWER for orders, payments, refunds, cancellations)
 */

import {
  isTransitionAllowed,
  getAllowedTransitions,
} from "../src/lib/order/lifecycle";
import {
  createOrderSchema,
  previewOrderPricingSchema,
  deliveryAddressSchema,
} from "../src/lib/order/validation";
import {
  recordManualPaymentSchema,
  recordRefundSchema,
} from "../src/lib/payment/validation";
import {
  canWriteOrdersAndCustomers,
  canRecordPayments,
  canProcessRefunds,
  canCancelOrRejectOrder,
} from "../mobile/src/utils/rbac";

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`[PASS] ${label}`);
    passed++;
  } else {
    console.error(`[FAIL] ${label}`);
    failed++;
  }
}

async function runPrompt59Suite() {
  console.log("=================================================================");
  console.log("  PROMPT 59 – ORDERS & CUSTOMERS VERIFICATION SUITE");
  console.log("=================================================================\n");

  // 1. Order Lifecycle Transitions
  console.log("--- 1. Order Lifecycle Transitions ---");
  assert(
    isTransitionAllowed("DRAFT", "PENDING_APPROVAL") === true,
    "DRAFT -> PENDING_APPROVAL is allowed"
  );
  assert(
    isTransitionAllowed("PENDING_APPROVAL", "APPROVED") === true,
    "PENDING_APPROVAL -> APPROVED is allowed"
  );
  assert(
    isTransitionAllowed("APPROVED", "PROCESSING") === true,
    "APPROVED -> PROCESSING is allowed"
  );
  assert(
    isTransitionAllowed("PROCESSING", "READY_TO_SHIP") === true,
    "PROCESSING -> READY_TO_SHIP is allowed"
  );
  assert(
    isTransitionAllowed("READY_TO_SHIP", "SHIPPED") === true,
    "READY_TO_SHIP -> SHIPPED is allowed"
  );
  assert(
    isTransitionAllowed("SHIPPED", "DELIVERED") === true,
    "SHIPPED -> DELIVERED is allowed"
  );
  assert(
    isTransitionAllowed("DRAFT", "DELIVERED") === false,
    "DRAFT -> DELIVERED skip transition is rejected"
  );
  assert(
    isTransitionAllowed("DELIVERED", "CANCELLED") === false,
    "DELIVERED -> CANCELLED is rejected"
  );
  assert(
    getAllowedTransitions("DELIVERED").length === 0,
    "DELIVERED is a terminal state with no allowed transitions"
  );
  assert(
    getAllowedTransitions("CANCELLED").length === 0,
    "CANCELLED is a terminal state with no allowed transitions"
  );
  assert(
    getAllowedTransitions("REJECTED").length === 0,
    "REJECTED is a terminal state with no allowed transitions"
  );

  // 2. Manual Order Creation & Pricing Preview Validation
  console.log("\n--- 2. Manual Order Creation & Pricing Preview Validation ---");
  const validAddress = deliveryAddressSchema.safeParse({
    fullName: "Aarav Sharma",
    phone: "+919876543210",
    addressLine1: "42 MG Road, Indiranagar",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560038",
    country: "IN",
  });
  assert(validAddress.success === true, "Valid delivery address passes deliveryAddressSchema");

  const emptyItemsOrder = createOrderSchema.safeParse({
    customerId: "cust_123",
    items: [],
    deliveryAddress: {
      fullName: "Aarav Sharma",
      phone: "+919876543210",
      addressLine1: "42 MG Road",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      country: "IN",
    },
  });
  assert(
    emptyItemsOrder.success === false,
    "createOrderSchema rejects order with empty items array"
  );

  const validOrder = createOrderSchema.safeParse({
    customerId: "cust_123",
    items: [
      {
        productId: "prod_1",
        variantId: "var_1",
        quantity: 2,
      },
    ],
    deliveryAddress: {
      fullName: "Aarav Sharma",
      phone: "+919876543210",
      addressLine1: "42 MG Road",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      country: "IN",
    },
    reserveStock: true,
    idempotencyKey: "mobile-ord-001",
  });
  assert(validOrder.success === true, "Valid manual order payload passes createOrderSchema");

  const validPreview = previewOrderPricingSchema.safeParse({
    items: [
      {
        productId: "prod_1",
        variantId: "var_1",
        quantity: 1,
      },
    ],
  });
  assert(validPreview.success === true, "Valid pricing preview payload passes previewOrderPricingSchema");

  const emptyPreview = previewOrderPricingSchema.safeParse({
    items: [],
  });
  assert(
    emptyPreview.success === false,
    "previewOrderPricingSchema rejects empty items array"
  );

  // 3. Payment & Refund Validation
  console.log("\n--- 3. Payment & Refund Validation ---");
  const validPayment = recordManualPaymentSchema.safeParse({
    method: "UPI",
    amount: 1499,
    reference: "UPI-REF-12345",
    note: "Paid via GPay",
  });
  assert(validPayment.success === true, "Valid manual payment passes recordManualPaymentSchema");

  const zeroPayment = recordManualPaymentSchema.safeParse({
    method: "CASH",
    amount: 0,
  });
  assert(
    zeroPayment.success === false,
    "recordManualPaymentSchema rejects zero or non-positive amount"
  );

  const validRefund = recordRefundSchema.safeParse({
    amount: 500,
    reason: "Customer requested partial refund for damaged packaging",
  });
  assert(validRefund.success === true, "Valid refund with reason passes recordRefundSchema");

  const missingRefundReason = recordRefundSchema.safeParse({
    amount: 500,
    reason: "",
  });
  assert(
    missingRefundReason.success === false,
    "recordRefundSchema rejects refund with empty reason"
  );

  // 4. RBAC Permission Matrix
  console.log("\n--- 4. RBAC Permission Matrix ---");
  assert(canWriteOrdersAndCustomers("OWNER") === true, "OWNER can write orders & customers");
  assert(canWriteOrdersAndCustomers("ADMIN") === true, "ADMIN can write orders & customers");
  assert(canWriteOrdersAndCustomers("AGENT") === true, "AGENT can write orders & customers");
  assert(canWriteOrdersAndCustomers("VIEWER") === false, "VIEWER cannot write orders & customers");

  assert(canRecordPayments("OWNER") === true, "OWNER can record manual payments");
  assert(canRecordPayments("ADMIN") === true, "ADMIN can record manual payments");
  assert(canRecordPayments("AGENT") === true, "AGENT can record manual payments");
  assert(canRecordPayments("VIEWER") === false, "VIEWER cannot record manual payments");

  assert(canProcessRefunds("OWNER") === true, "OWNER can process refunds");
  assert(canProcessRefunds("ADMIN") === true, "ADMIN can process refunds");
  assert(canProcessRefunds("AGENT") === false, "AGENT cannot process refunds");
  assert(canProcessRefunds("VIEWER") === false, "VIEWER cannot process refunds");

  assert(canCancelOrRejectOrder("OWNER") === true, "OWNER can cancel or reject orders");
  assert(canCancelOrRejectOrder("ADMIN") === true, "ADMIN can cancel or reject orders");
  assert(canCancelOrRejectOrder("AGENT") === false, "AGENT cannot cancel or reject orders");
  assert(canCancelOrRejectOrder("VIEWER") === false, "VIEWER cannot cancel or reject orders");

  console.log(`\n=================================================================`);
  console.log(`  RESULT: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

runPrompt59Suite().catch((err) => {
  console.error("Test suite error:", err);
  process.exit(1);
});
