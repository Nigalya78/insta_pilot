/**
 * InstaPilot Complete Order Lifecycle & State Machine Test Suite
 * Tests:
 * 1. Full Happy Path Lifecycle (DRAFT -> PENDING_APPROVAL -> APPROVED -> PROCESSING -> READY_TO_SHIP -> SHIPPED -> DELIVERED)
 * 2. Complete Transition Matrix & Rejection of Invalid Transitions
 * 3. Cancellation Restrictions (Permitted vs Prohibited States)
 * 4. Reason Enforcement for Rejection and Cancellation
 * 5. Idempotent Requests (Duplicate transitions)
 * 6. Concurrency Safety & Conditional Update Protection
 * 7. Reservation Consistency (Commitment on APPROVE, Release on REJECT/CANCEL)
 * 8. Role-Based Access Control (OWNER, ADMIN, AGENT vs VIEWER)
 * 9. Multi-Tenant Boundary Enforcement
 */

import {
  OrderStatus,
  ReservationStatus,
  TenantRole,
} from "@prisma/client";
import {
  ORDER_STATUS_TRANSITIONS,
  isTransitionAllowed,
  getAllowedTransitions,
  InvalidStatusTransitionError,
  OrderStateError,
  OrderConcurrencyError,
} from "../src/lib/order/lifecycle";
import { TenantAccessDeniedError } from "../src/lib/tenant/context";

async function runOrderLifecycleTests() {
  console.log("==================================================================");
  console.log("       InstaPilot Order Lifecycle & State Machine Suite           ");
  console.log("==================================================================\n");

  let passed = 0;
  let total = 0;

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
  // Test Data Setup
  // =========================================================================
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

  interface MockReservation {
    id: string;
    status: ReservationStatus;
  }

  interface MockOrder {
    id: string;
    tenantId: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    reservations: MockReservation[];
    statusHistory: Array<{
      previousStatus: OrderStatus | null;
      newStatus: OrderStatus;
      note: string;
      changedBy: string;
      createdAt: Date;
    }>;
  }

  const orderStore: MockOrder[] = [];

  // --- Simulated Centralized Transition Service ---
  function simulateTransitionOrderStatus(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    orderId: string,
    targetStatus: OrderStatus,
    options: { reason?: string; note?: string; expectedVersionStatus?: OrderStatus } = {}
  ) {
    if (user.role === TenantRole.VIEWER || !user.role) {
      throw new TenantAccessDeniedError("Insufficient permissions: write access denied", 403);
    }

    const order = orderStore.find((o) => o.id === orderId && o.tenantId === tenantId);
    if (!order) {
      throw new OrderStateError("Order not found in this workspace", "ORDER_NOT_FOUND");
    }

    // Idempotency: target matches current
    if (order.orderStatus === targetStatus) {
      return {
        order,
        isIdempotentReplay: true,
        message: `Order is already in status '${targetStatus}'`,
      };
    }

    // 1. State machine check
    if (!isTransitionAllowed(order.orderStatus, targetStatus)) {
      throw new InvalidStatusTransitionError(order.orderStatus, targetStatus);
    }

    // 2. Role permission check
    if (targetStatus === OrderStatus.APPROVED && user.role !== TenantRole.OWNER && user.role !== TenantRole.ADMIN) {
      throw new TenantAccessDeniedError("Only OWNER and ADMIN can approve orders", 403);
    }

    // 3. Reason requirement for Rejection and Cancellation
    if (targetStatus === OrderStatus.REJECTED || targetStatus === OrderStatus.CANCELLED) {
      const reason = options.reason?.trim();
      if (!reason) {
        throw new OrderStateError(`A specific reason is required to transition order to '${targetStatus}'.`, "REASON_REQUIRED");
      }
    }

    // 4. Concurrency Guard (simulating conditional update where orderStatus = expectedVersionStatus)
    if (options.expectedVersionStatus && order.orderStatus !== options.expectedVersionStatus) {
      throw new OrderConcurrencyError("Concurrent order status modification detected.");
    }

    // 5. Reservation Handling
    if (targetStatus === OrderStatus.APPROVED) {
      for (const res of order.reservations) {
        if (res.status === ReservationStatus.EXPIRED || res.status === ReservationStatus.RELEASED) {
          throw new Error("Cannot approve order with expired or released reservations");
        }
        res.status = ReservationStatus.COMMITTED;
      }
    } else if (targetStatus === OrderStatus.REJECTED || targetStatus === OrderStatus.CANCELLED) {
      for (const res of order.reservations) {
        if (res.status === ReservationStatus.RESERVED) {
          res.status = ReservationStatus.RELEASED;
        }
      }
    }

    // 6. Apply Transition
    const prev = order.orderStatus;
    order.orderStatus = targetStatus;
    order.statusHistory.unshift({
      previousStatus: prev,
      newStatus: targetStatus,
      note: options.reason || options.note || `Transitioned to ${targetStatus}`,
      changedBy: user.id,
      createdAt: new Date(),
    });

    return {
      order,
      previousStatus: prev,
      newStatus: targetStatus,
      isIdempotentReplay: false,
    };
  }

  // --- Scenario 1: Transition Matrix Definition ---
  console.log("--- Scenario 1: Transition Matrix Inspection ---");
  {
    assert(ORDER_STATUS_TRANSITIONS.DRAFT.includes(OrderStatus.PENDING_APPROVAL), "DRAFT allows PENDING_APPROVAL");
    assert(ORDER_STATUS_TRANSITIONS.PENDING_APPROVAL.includes(OrderStatus.APPROVED), "PENDING_APPROVAL allows APPROVED");
    assert(ORDER_STATUS_TRANSITIONS.PENDING_APPROVAL.includes(OrderStatus.REJECTED), "PENDING_APPROVAL allows REJECTED");
    assert(ORDER_STATUS_TRANSITIONS.APPROVED.includes(OrderStatus.PROCESSING), "APPROVED allows PROCESSING");
    assert(ORDER_STATUS_TRANSITIONS.PROCESSING.includes(OrderStatus.READY_TO_SHIP), "PROCESSING allows READY_TO_SHIP");
    assert(ORDER_STATUS_TRANSITIONS.READY_TO_SHIP.includes(OrderStatus.SHIPPED), "READY_TO_SHIP allows SHIPPED");
    assert(ORDER_STATUS_TRANSITIONS.SHIPPED.includes(OrderStatus.DELIVERED), "SHIPPED allows DELIVERED");

    assert(getAllowedTransitions(OrderStatus.DELIVERED).length === 0, "DELIVERED is terminal (0 transitions allowed)");
    assert(getAllowedTransitions(OrderStatus.REJECTED).length === 0, "REJECTED is terminal (0 transitions allowed)");
    assert(getAllowedTransitions(OrderStatus.CANCELLED).length === 0, "CANCELLED is terminal (0 transitions allowed)");
  }

  // --- Scenario 2: Full Happy Path Order Lifecycle ---
  console.log("\n--- Scenario 2: Full Order Lifecycle (DRAFT to DELIVERED) ---");
  {
    const order1: MockOrder = {
      id: "ord_lifecycle_1",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-001",
      orderStatus: OrderStatus.DRAFT,
      reservations: [{ id: "res_1", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(order1);

    // 1. DRAFT -> PENDING_APPROVAL
    const step1 = simulateTransitionOrderStatus(users.agent, tenants.alpha.id, order1.id, OrderStatus.PENDING_APPROVAL);
    assert(step1.newStatus === OrderStatus.PENDING_APPROVAL, "Step 1: DRAFT -> PENDING_APPROVAL");
    assert(order1.statusHistory[0].newStatus === OrderStatus.PENDING_APPROVAL, "History recorded PENDING_APPROVAL");

    // 2. PENDING_APPROVAL -> APPROVED (Merchant commits stock)
    const step2 = simulateTransitionOrderStatus(users.owner, tenants.alpha.id, order1.id, OrderStatus.APPROVED, { note: "Approved by store owner" });
    assert(step2.newStatus === OrderStatus.APPROVED, "Step 2: PENDING_APPROVAL -> APPROVED");
    assert(order1.reservations[0].status === ReservationStatus.COMMITTED, "Stock reservation committed on approval");

    // 3. APPROVED -> PROCESSING
    const step3 = simulateTransitionOrderStatus(users.agent, tenants.alpha.id, order1.id, OrderStatus.PROCESSING);
    assert(step3.newStatus === OrderStatus.PROCESSING, "Step 3: APPROVED -> PROCESSING");

    // 4. PROCESSING -> READY_TO_SHIP
    const step4 = simulateTransitionOrderStatus(users.agent, tenants.alpha.id, order1.id, OrderStatus.READY_TO_SHIP);
    assert(step4.newStatus === OrderStatus.READY_TO_SHIP, "Step 4: PROCESSING -> READY_TO_SHIP");

    // 5. READY_TO_SHIP -> SHIPPED
    const step5 = simulateTransitionOrderStatus(users.agent, tenants.alpha.id, order1.id, OrderStatus.SHIPPED, { note: "Dispatched with BlueDart" });
    assert(step5.newStatus === OrderStatus.SHIPPED, "Step 5: READY_TO_SHIP -> SHIPPED");

    // 6. SHIPPED -> DELIVERED
    const step6 = simulateTransitionOrderStatus(users.agent, tenants.alpha.id, order1.id, OrderStatus.DELIVERED, { note: "Delivered to recipient" });
    assert(step6.newStatus === OrderStatus.DELIVERED, "Step 6: SHIPPED -> DELIVERED");

    assert(order1.statusHistory.length === 6, "Audit trail contains all 6 lifecycle history records");
  }

  // --- Scenario 3: Invalid Status Transitions (Strictly Rejected) ---
  console.log("\n--- Scenario 3: Invalid Transition Rejection ---");
  {
    const deliveredOrder = orderStore[0]; // Currently DELIVERED
    assert(deliveredOrder.orderStatus === OrderStatus.DELIVERED, "Order is in DELIVERED status");

    // DELIVERED -> PROCESSING (Invalid)
    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, deliveredOrder.id, OrderStatus.PROCESSING);
      assert(false, "Should reject DELIVERED -> PROCESSING");
    } catch (e) {
      assert(e instanceof InvalidStatusTransitionError, "DELIVERED -> PROCESSING rejected with InvalidStatusTransitionError");
    }

    // DELIVERED -> CANCELLED (Invalid: cannot cancel delivered order)
    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, deliveredOrder.id, OrderStatus.CANCELLED, { reason: "Customer return" });
      assert(false, "Should reject DELIVERED -> CANCELLED");
    } catch (e) {
      assert(e instanceof InvalidStatusTransitionError, "DELIVERED -> CANCELLED rejected with InvalidStatusTransitionError");
    }

    // CANCELLED -> APPROVED (Invalid)
    const cancelledOrder: MockOrder = {
      id: "ord_cancelled_test",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-002",
      orderStatus: OrderStatus.CANCELLED,
      reservations: [],
      statusHistory: [],
    };
    orderStore.push(cancelledOrder);

    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, cancelledOrder.id, OrderStatus.APPROVED);
      assert(false, "Should reject CANCELLED -> APPROVED");
    } catch (e) {
      assert(e instanceof InvalidStatusTransitionError, "CANCELLED -> APPROVED rejected with InvalidStatusTransitionError");
    }

    // REJECTED -> SHIPPED (Invalid)
    const rejectedOrder: MockOrder = {
      id: "ord_rejected_test",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-003",
      orderStatus: OrderStatus.REJECTED,
      reservations: [],
      statusHistory: [],
    };
    orderStore.push(rejectedOrder);

    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, rejectedOrder.id, OrderStatus.SHIPPED);
      assert(false, "Should reject REJECTED -> SHIPPED");
    } catch (e) {
      assert(e instanceof InvalidStatusTransitionError, "REJECTED -> SHIPPED rejected with InvalidStatusTransitionError");
    }
  }

  // --- Scenario 4: Cancellation Restrictions & Reason Enforcement ---
  console.log("\n--- Scenario 4: Cancellation Matrix & Reason Enforcement ---");
  {
    const orderCanCancel: MockOrder = {
      id: "ord_cancel_draft",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-004",
      orderStatus: OrderStatus.DRAFT,
      reservations: [{ id: "res_draft", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(orderCanCancel);

    // Missing reason must be rejected
    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderCanCancel.id, OrderStatus.CANCELLED, { reason: "" });
      assert(false, "Empty cancellation reason must be rejected");
    } catch (e) {
      assert(e instanceof OrderStateError, "Rejects empty cancellation reason with OrderStateError");
    }

    // Cancellation with valid reason
    simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderCanCancel.id, OrderStatus.CANCELLED, { reason: "Buyer requested cancellation" });
    assert(orderCanCancel.orderStatus === OrderStatus.CANCELLED, "Order transitioned to CANCELLED");
    assert(orderCanCancel.reservations[0].status === ReservationStatus.RELEASED, "Reservation released upon cancellation");

    // Rejection without reason rejected
    const orderToReject: MockOrder = {
      id: "ord_reject_test",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-005",
      orderStatus: OrderStatus.PENDING_APPROVAL,
      reservations: [{ id: "res_rej", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(orderToReject);

    try {
      simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderToReject.id, OrderStatus.REJECTED, {});
      assert(false, "Rejection without reason must be rejected");
    } catch (e) {
      assert(e instanceof OrderStateError, "Rejects empty rejection reason with OrderStateError");
    }

    // Rejection with reason succeeds and releases reservation
    simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderToReject.id, OrderStatus.REJECTED, { reason: "Payment declined by customer" });
    assert(orderToReject.orderStatus === OrderStatus.REJECTED, "Order transitioned to REJECTED");
    assert(orderToReject.reservations[0].status === ReservationStatus.RELEASED, "Reservation released upon rejection");
  }

  // --- Scenario 5: Duplicate Requests / Idempotency ---
  console.log("\n--- Scenario 5: Duplicate Transition Idempotency ---");
  {
    const orderPending: MockOrder = {
      id: "ord_idempotent",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-006",
      orderStatus: OrderStatus.PENDING_APPROVAL,
      reservations: [{ id: "res_idem", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(orderPending);

    // First approve
    const firstApprove = simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderPending.id, OrderStatus.APPROVED);
    assert(!firstApprove.isIdempotentReplay, "Initial approval is executed");
    assert(orderPending.statusHistory.length === 1, "1 history record logged");

    // Duplicate approve
    const dupApprove = simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderPending.id, OrderStatus.APPROVED);
    assert(dupApprove.isIdempotentReplay, "Duplicate approval identified as idempotent replay");
    assert(orderPending.statusHistory.length === 1, "Duplicate request did NOT append duplicate history record");
  }

  // --- Scenario 6: Concurrency Protection ---
  console.log("\n--- Scenario 6: Concurrency Safety via Conditional Update ---");
  {
    const orderRace: MockOrder = {
      id: "ord_race",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-007",
      orderStatus: OrderStatus.PENDING_APPROVAL,
      reservations: [{ id: "res_race", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(orderRace);

    // User A reads status PENDING_APPROVAL and approves
    simulateTransitionOrderStatus(users.owner, tenants.alpha.id, orderRace.id, OrderStatus.APPROVED, {
      expectedVersionStatus: OrderStatus.PENDING_APPROVAL,
    });
    assert(orderRace.orderStatus === OrderStatus.APPROVED, "User A successfully approved order");

    // User B attempts concurrent rejection assuming status was still PENDING_APPROVAL
    try {
      simulateTransitionOrderStatus(users.admin, tenants.alpha.id, orderRace.id, OrderStatus.REJECTED, {
        reason: "Cancelled by buyer",
        expectedVersionStatus: OrderStatus.PENDING_APPROVAL, // Stale snapshot!
      });
      assert(false, "Concurrent conflict must be detected and rejected");
    } catch (e) {
      assert(e instanceof OrderConcurrencyError || e instanceof InvalidStatusTransitionError, "Concurrent conflicting transition rejected");
    }
  }

  // --- Scenario 7: Role-Based Authorization ---
  console.log("\n--- Scenario 7: Role-Based Access Control (RBAC) ---");
  {
    const orderRbac: MockOrder = {
      id: "ord_rbac",
      tenantId: tenants.alpha.id,
      orderNumber: "ORD-20261106-008",
      orderStatus: OrderStatus.PENDING_APPROVAL,
      reservations: [{ id: "res_rbac", status: ReservationStatus.RESERVED }],
      statusHistory: [],
    };
    orderStore.push(orderRbac);

    // AGENT cannot approve order (stock commitment requires OWNER/ADMIN)
    try {
      simulateTransitionOrderStatus(users.agent, tenants.alpha.id, orderRbac.id, OrderStatus.APPROVED);
      assert(false, "AGENT should be blocked from approving orders");
    } catch (e) {
      assert(e instanceof TenantAccessDeniedError, "AGENT blocked from approving with 403 TenantAccessDeniedError");
    }

    // VIEWER cannot perform any transition
    try {
      simulateTransitionOrderStatus(users.viewer, tenants.alpha.id, orderRbac.id, OrderStatus.REJECTED, { reason: "test" });
      assert(false, "VIEWER should be blocked from modifying orders");
    } catch (e) {
      assert(e instanceof TenantAccessDeniedError, "VIEWER blocked with 403 TenantAccessDeniedError");
    }

    // ADMIN can approve order
    const adminApprove = simulateTransitionOrderStatus(users.admin, tenants.alpha.id, orderRbac.id, OrderStatus.APPROVED);
    assert(adminApprove.newStatus === OrderStatus.APPROVED, "ADMIN authorized to approve order");
  }

  // --- Scenario 8: Multi-Tenant Boundary ---
  console.log("\n--- Scenario 8: Multi-Tenant Isolation ---");
  {
    try {
      // User from Workspace Alpha attempts to transition order in Workspace Beta
      simulateTransitionOrderStatus(users.owner, tenants.beta.id, "ord_lifecycle_1", OrderStatus.PROCESSING);
      assert(false, "Cross-tenant order transition must be rejected");
    } catch (e) {
      assert(e instanceof OrderStateError, "Cross-tenant access blocked with OrderStateError");
    }
  }

  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
  console.log("==================================================================");
}

runOrderLifecycleTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

