/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  processReservationExpirations,
  type ExpirationWorkerResult,
} from "../src/lib/inventory/expiration-worker";
import {
  ReservationStatus,
  InventoryMovementType,
  InventoryTrackingMode,
} from "@prisma/client";

async function runExpirationWorkerTests() {
  console.log("==================================================================");
  console.log("    InstaPilot Inventory Reservation Expiration Worker Tests      ");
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
    }
  }

  interface MockReservation {
    id: string;
    tenantId: string;
    inventoryId: string;
    quantity: number;
    status: ReservationStatus;
    referenceType: string | null;
    referenceId: string | null;
    expiresAt: Date | null;
    createdAt: Date;
    inventory: MockInventory;
  }

  interface MockInventory {
    id: string;
    tenantId: string;
    productId: string;
    variantId: string | null;
    trackingMode: InventoryTrackingMode;
    physicalQuantity: number;
    reservedQuantity: number;
    lowStockThreshold: number | null;
    product: { id: string; name: string };
    variant: { id: string; sku: string; variantName: string } | null;
  }

  interface MockMovement {
    id: string;
    tenantId: string;
    inventoryId: string;
    movementType: InventoryMovementType;
    quantity: number;
    previousQuantity: number;
    newQuantity: number;
    referenceType: string | null;
    referenceId: string | null;
    note: string | null;
    performedBy: string | null;
  }

  // Setup test mock state
  const mockInventories: Record<string, MockInventory> = {
    "inv-1": {
      id: "inv-1",
      tenantId: "tenant-alpha",
      productId: "prod-1",
      variantId: "var-1",
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 20,
      reservedQuantity: 10,
      lowStockThreshold: 5,
      product: { id: "prod-1", name: "Linen Shirt" },
      variant: { id: "var-1", sku: "LIN-S", variantName: "S / Blue" },
    },
  };

  const mockReservations: Record<string, MockReservation> = {};
  const mockMovements: MockMovement[] = [];
  const mockAlerts: any[] = [];
  let movementSeq = 1;

  function createMockReservation(params: {
    id: string;
    tenantId: string;
    inventoryId: string;
    quantity: number;
    status: ReservationStatus;
    expiresAt: Date | null;
  }): MockReservation {
    const res: MockReservation = {
      id: params.id,
      tenantId: params.tenantId,
      inventoryId: params.inventoryId,
      quantity: params.quantity,
      status: params.status,
      referenceType: "ORDER",
      referenceId: "ref-1",
      expiresAt: params.expiresAt,
      createdAt: new Date(),
      inventory: mockInventories[params.inventoryId],
    };
    mockReservations[params.id] = res;
    return res;
  }

  const mockClient: any = {
    inventoryReservation: {
      findMany: async ({ where, take, orderBy }: any) => {
        let list = Object.values(mockReservations);
        if (where.status) {
          list = list.filter((r) => r.status === where.status);
        }
        if (where.expiresAt?.lte) {
          list = list.filter((r) => r.expiresAt !== null && r.expiresAt <= where.expiresAt.lte);
        }
        if (where.tenantId) {
          list = list.filter((r) => r.tenantId === where.tenantId);
        }
        if (orderBy?.expiresAt === "asc") {
          list.sort((a, b) => (a.expiresAt?.getTime() ?? 0) - (b.expiresAt?.getTime() ?? 0));
        }
        if (take) {
          list = list.slice(0, take);
        }
        return list.map((r) => JSON.parse(JSON.stringify(r)));
      },
      findUnique: async ({ where }: any) => {
        const item = mockReservations[where.id];
        return item ? JSON.parse(JSON.stringify(item)) : null;
      },
      update: async ({ where, data }: any) => {
        const item = mockReservations[where.id];
        if (!item) throw new Error("Reservation not found");
        if (data.status) item.status = data.status;
        return JSON.parse(JSON.stringify(item));
      },
    },
    inventory: {
      update: async ({ where, data }: any) => {
        const item = mockInventories[where.id];
        if (!item) throw new Error("Inventory not found");
        if (data.reservedQuantity?.decrement !== undefined) {
          item.reservedQuantity = Math.max(0, item.reservedQuantity - data.reservedQuantity.decrement);
        }
        return JSON.parse(JSON.stringify(item));
      },
      findUnique: async ({ where }: any) => {
        const item = mockInventories[where.id];
        return item ? JSON.parse(JSON.stringify(item)) : null;
      },
    },
    inventoryMovement: {
      create: async ({ data }: any) => {
        const m: MockMovement = {
          id: `mov-${movementSeq++}`,
          ...data,
        };
        mockMovements.push(m);
        return m;
      },
    },
    inventoryAlert: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        mockAlerts.push(data);
        return data;
      },
      update: async () => null,
    },
    $transaction: async (fn: any) => {
      return fn(mockClient);
    },
  };

  const fixedNow = new Date("2026-11-05T12:00:00Z");

  // =========================================================================
  // TEST 1: Expiration Boundaries (expired vs active)
  // =========================================================================
  console.log("--- Test 1: Expiration Boundaries ---");

  // Expired: expiresAt 5 minutes in the past
  createMockReservation({
    id: "res-expired-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-1",
    quantity: 3,
    status: ReservationStatus.RESERVED,
    expiresAt: new Date("2026-11-05T11:55:00Z"),
  });

  // Future: expiresAt 10 minutes in the future
  createMockReservation({
    id: "res-future-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-1",
    quantity: 4,
    status: ReservationStatus.RESERVED,
    expiresAt: new Date("2026-11-05T12:10:00Z"),
  });

  // Initial reserved stock is 10
  assert(mockInventories["inv-1"].reservedQuantity === 10, "Initial reserved quantity is 10");

  const run1: ExpirationWorkerResult = await processReservationExpirations(
    { now: fixedNow, batchSize: 50 },
    mockClient
  );

  assert(run1.checkedCount === 1, "Checked only the 1 expired reservation; future reservation was excluded from query");
  assert(run1.expiredCount === 1, "Expired count is 1");
  assert(run1.expiredReservationIds.includes("res-expired-1"), "Expired ID matches res-expired-1");
  assert(mockReservations["res-expired-1"].status === ReservationStatus.EXPIRED, "res-expired-1 status changed to EXPIRED");
  assert(mockReservations["res-future-1"].status === ReservationStatus.RESERVED, "res-future-1 remains untouched in RESERVED status");
  assert(mockInventories["inv-1"].reservedQuantity === 7, "Reserved stock decremented from 10 to 7 (3 units released)");
  assert(mockMovements.length === 1, "Exactly 1 ORDER_RELEASED movement record created");
  assert(mockMovements[0].movementType === InventoryMovementType.ORDER_RELEASED, "Movement type is ORDER_RELEASED");
  assert(mockMovements[0].referenceType === "EXPIRATION", "Movement referenceType is EXPIRATION");
  assert(mockMovements[0].referenceId === "res-expired-1", "Movement referenceId links to expired reservation");

  // =========================================================================
  // TEST 2: Duplicate Execution (Idempotency)
  // =========================================================================
  console.log("\n--- Test 2: Idempotent Execution & Duplicate Prevention ---");

  const run2: ExpirationWorkerResult = await processReservationExpirations(
    { now: fixedNow, batchSize: 50 },
    mockClient
  );

  assert(run2.checkedCount === 0 && run2.expiredCount === 0, "Second consecutive run checks 0 and expires 0 records");
  assert(mockInventories["inv-1"].reservedQuantity === 7, "Reserved quantity remains untouched at 7");
  assert(mockMovements.length === 1, "No duplicate movements created");

  // =========================================================================
  // TEST 3: State Machine Guards: Committed & Released Reservations Cannot Expire
  // =========================================================================
  console.log("\n--- Test 3: Committed & Released Reservations Protection ---");

  // Create already committed reservation with expired timestamp
  createMockReservation({
    id: "res-committed-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-1",
    quantity: 2,
    status: ReservationStatus.COMMITTED,
    expiresAt: new Date("2026-11-05T11:50:00Z"),
  });

  // Create already released reservation with expired timestamp
  createMockReservation({
    id: "res-released-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-1",
    quantity: 2,
    status: ReservationStatus.RELEASED,
    expiresAt: new Date("2026-11-05T11:50:00Z"),
  });

  const run3: ExpirationWorkerResult = await processReservationExpirations(
    { now: fixedNow, batchSize: 50 },
    mockClient
  );

  assert(run3.expiredCount === 0, "Committed and released reservations with past timestamps do NOT expire");
  assert(mockReservations["res-committed-1"].status === ReservationStatus.COMMITTED, "COMMITTED status preserved");
  assert(mockReservations["res-released-1"].status === ReservationStatus.RELEASED, "RELEASED status preserved");
  assert(mockInventories["inv-1"].reservedQuantity === 7, "Reserved quantity preserved at 7");

  // =========================================================================
  // TEST 4: Batch Processing & Pagination Limits
  // =========================================================================
  console.log("\n--- Test 4: Batch Processing & Cursor/Backlog Handling ---");

  // Create 6 expired reservations
  for (let i = 1; i <= 6; i++) {
    createMockReservation({
      id: `res-batch-${i}`,
      tenantId: "tenant-alpha",
      inventoryId: "inv-1",
      quantity: 1,
      status: ReservationStatus.RESERVED,
      expiresAt: new Date(`2026-11-05T11:0${i}:00Z`),
    });
  }

  // Run with batchSize = 2, maxBatches = 2 (processes at most 4 items)
  const batchRun1 = await processReservationExpirations(
    { now: fixedNow, batchSize: 2, maxBatches: 2 },
    mockClient
  );

  assert(batchRun1.batchesProcessed === 2, "Processed exactly 2 batches");
  assert(batchRun1.expiredCount === 4, "Expired 4 reservations across the 2 batches");
  assert(batchRun1.hasMore === true, "Accurately reports hasMore = true (backlog remaining)");

  // Run next iteration to clear the remaining 2
  const batchRun2 = await processReservationExpirations(
    { now: fixedNow, batchSize: 2, maxBatches: 2 },
    mockClient
  );

  assert(batchRun2.expiredCount === 2, "Second run cleared remaining 2 reservations");
  assert(batchRun2.hasMore === false, "Reports hasMore = false once backlog is fully cleared");

  // =========================================================================
  // TEST 5: Error Isolation & Non-PII Logging
  // =========================================================================
  console.log("\n--- Test 5: Error Isolation & Fault Tolerance ---");

  createMockReservation({
    id: "res-faulty-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-non-existent", // Missing inventory will trigger error
    quantity: 1,
    status: ReservationStatus.RESERVED,
    expiresAt: new Date("2026-11-05T11:00:00Z"),
  });

  createMockReservation({
    id: "res-healthy-1",
    tenantId: "tenant-alpha",
    inventoryId: "inv-1",
    quantity: 1,
    status: ReservationStatus.RESERVED,
    expiresAt: new Date("2026-11-05T11:00:00Z"),
  });

  let loggerOutput = "";
  const errorRun = await processReservationExpirations(
    {
      now: fixedNow,
      batchSize: 10,
      logger: (msg, meta) => {
        loggerOutput += `${msg} ${JSON.stringify(meta || {})} `;
      },
    },
    mockClient
  );

  assert(errorRun.errors.length === 1, "Recorded exactly 1 error in error report");
  assert(errorRun.errors[0].reservationId === "res-faulty-1", "Error attributes to res-faulty-1");
  assert(errorRun.expiredCount === 1, "Healthy reservation succeeded despite fault on sibling record");
  assert(errorRun.expiredReservationIds.includes("res-healthy-1"), "res-healthy-1 was successfully expired");
  assert(
    !loggerOutput.includes("password") && !loggerOutput.includes("email") && !loggerOutput.includes("price"),
    "Logs contain zero sensitive PII"
  );

  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${total - passed}`);
  console.log("==================================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runExpirationWorkerTests().catch((err) => {
  console.error("Test execution error:", err);
  process.exit(1);
});

