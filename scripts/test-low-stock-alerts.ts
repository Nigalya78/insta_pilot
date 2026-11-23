/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  determineStockStatus,
  evaluateInventoryAlert,
  evaluateWorkspaceAlerts,
  InventoryAlertType,
  InventoryAlertStatus,
  type AlertEvaluationResult,
} from "../src/lib/inventory/alert";
import { InventoryTrackingMode } from "@prisma/client";

async function runLowStockAlertTests() {
  console.log("==================================================================");
  console.log("       InstaPilot Low-Stock Detection & Alerts Test Suite        ");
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

  // =========================================================================
  // SECTION 1: Stock Status Determination & Boundary Logic
  // =========================================================================
  console.log("--- Section 1: Stock Status Determination & Threshold Boundaries ---");

  // Available > threshold -> IN_STOCK
  const statusInStock = determineStockStatus(10, 2, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusInStock === "IN_STOCK", "Physical 10, Reserved 2 (Available 8) > Threshold 5 => IN_STOCK");

  // Available == threshold -> LOW_STOCK
  const statusBoundaryLow = determineStockStatus(10, 5, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusBoundaryLow === "LOW_STOCK", "Physical 10, Reserved 5 (Available 5) == Threshold 5 => LOW_STOCK");

  // Available == threshold + 1 -> IN_STOCK
  const statusBoundaryJustAbove = determineStockStatus(10, 4, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusBoundaryJustAbove === "IN_STOCK", "Physical 10, Reserved 4 (Available 6) > Threshold 5 => IN_STOCK");

  // Available == 1 -> LOW_STOCK
  const statusOneLeft = determineStockStatus(1, 0, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusOneLeft === "LOW_STOCK", "Available 1 <= Threshold 5 => LOW_STOCK");

  // Available == 0 -> OUT_OF_STOCK
  const statusZero = determineStockStatus(0, 0, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusZero === "OUT_OF_STOCK", "Physical 0, Reserved 0 (Available 0) => OUT_OF_STOCK");

  // Physical equals Reserved -> Available 0 -> OUT_OF_STOCK
  const statusAllReserved = determineStockStatus(5, 5, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusAllReserved === "OUT_OF_STOCK", "Physical 5, Reserved 5 (Available 0) => OUT_OF_STOCK");

  // Reserved > Physical -> Available negative -> OUT_OF_STOCK
  const statusNegativeAvail = determineStockStatus(4, 7, 5, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusNegativeAvail === "OUT_OF_STOCK", "Physical 4, Reserved 7 (Available -3) => OUT_OF_STOCK");

  // Default threshold when null / undefined: defaults to 5
  const statusNullThresholdLow = determineStockStatus(5, 0, null, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusNullThresholdLow === "LOW_STOCK", "Default threshold (null) defaults to 5: Available 5 <= 5 => LOW_STOCK");

  const statusNullThresholdIn = determineStockStatus(6, 0, null, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusNullThresholdIn === "IN_STOCK", "Default threshold (null) defaults to 5: Available 6 > 5 => IN_STOCK");

  // Custom configured threshold: e.g. 20
  const statusHighThreshold = determineStockStatus(25, 10, 20, InventoryTrackingMode.TRACK_QUANTITY);
  assert(statusHighThreshold === "LOW_STOCK", "Custom threshold 20: Available 15 <= 20 => LOW_STOCK");

  // MADE_TO_ORDER products are exempted
  const statusMto = determineStockStatus(0, 0, 5, InventoryTrackingMode.MADE_TO_ORDER);
  assert(statusMto === "MADE_TO_ORDER", "MADE_TO_ORDER item returns MADE_TO_ORDER regardless of physical stock");

  // NOT_TRACKED products are exempted
  const statusNotTracked = determineStockStatus(0, 0, 5, InventoryTrackingMode.NOT_TRACKED);
  assert(statusNotTracked === "NOT_TRACKED", "NOT_TRACKED item returns NOT_TRACKED regardless of physical stock");

  // =========================================================================
  // SECTION 2: Mock Database Client for Alert Engine State Machine
  // =========================================================================
  console.log("\n--- Section 2: Alert Lifecycle, Duplicate Prevention & State Machine ---");

  interface MockAlert {
    id: string;
    tenantId: string;
    inventoryId: string;
    alertType: InventoryAlertType;
    message: string;
    status: InventoryAlertStatus;
    createdAt: Date;
    resolvedAt: Date | null;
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

  const mockInventoryRecords: Record<string, MockInventory> = {
    "inv-1": {
      id: "inv-1",
      tenantId: "tenant-alpha",
      productId: "prod-1",
      variantId: null,
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 20,
      reservedQuantity: 0,
      lowStockThreshold: 5,
      product: { id: "prod-1", name: "Premium Cotton Shirt" },
      variant: null,
    },
    "inv-mto": {
      id: "inv-mto",
      tenantId: "tenant-alpha",
      productId: "prod-2",
      variantId: null,
      trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
      physicalQuantity: 0,
      reservedQuantity: 0,
      lowStockThreshold: 5,
      product: { id: "prod-2", name: "Custom Tailored Blazer" },
      variant: null,
    },
  };

  const mockAlerts: MockAlert[] = [];
  let alertSeq = 1;

  const mockClient: any = {
    inventory: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        return mockInventoryRecords[where.id] ? JSON.parse(JSON.stringify(mockInventoryRecords[where.id])) : null;
      },
      findMany: async ({ where }: { where: { tenantId: string } }) => {
        return Object.values(mockInventoryRecords)
          .filter((i) => i.tenantId === where.tenantId)
          .map((i) => ({ id: i.id }));
      },
    },
    inventoryAlert: {
      findFirst: async ({ where }: any) => {
        const matches = mockAlerts.filter((a) => {
          if (a.inventoryId !== where.inventoryId) return false;
          if (a.tenantId !== where.tenantId) return false;
          if (where.status?.in && !where.status.in.includes(a.status)) return false;
          return true;
        });
        return matches.length > 0 ? matches[matches.length - 1] : null;
      },
      create: async ({ data }: any) => {
        const alert: MockAlert = {
          id: `alert-${alertSeq++}`,
          tenantId: data.tenantId,
          inventoryId: data.inventoryId,
          alertType: data.alertType,
          message: data.message,
          status: data.status || InventoryAlertStatus.ACTIVE,
          createdAt: new Date(),
          resolvedAt: null,
        };
        mockAlerts.push(alert);
        return { ...alert };
      },
      update: async ({ where, data }: any) => {
        const alert = mockAlerts.find((a) => a.id === where.id);
        if (!alert) throw new Error("Alert not found");
        if (data.status) alert.status = data.status;
        if (data.resolvedAt !== undefined) alert.resolvedAt = data.resolvedAt;
        return { ...alert };
      },
    },
  };

  // Test 2.1: Initial evaluation when IN_STOCK
  const eval1: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval1.stockStatus === "IN_STOCK" && eval1.alert === null && eval1.actionTaken === "UNCHANGED",
    "Initial evaluation with 20 available units: IN_STOCK, 0 alerts created, action: UNCHANGED"
  );
  assert(mockAlerts.length === 0, "No alerts stored in database when in stock");

  // Test 2.2: Stock drops to low stock (available 4 <= 5) -> Creates LOW_STOCK alert
  mockInventoryRecords["inv-1"].physicalQuantity = 4;
  const eval2: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval2.stockStatus === "LOW_STOCK" &&
      eval2.alert !== null &&
      eval2.alert.alertType === InventoryAlertType.LOW_STOCK &&
      eval2.alert.status === InventoryAlertStatus.ACTIVE &&
      eval2.actionTaken === "CREATED",
    "Stock drops to 4: LOW_STOCK active alert created with action: CREATED"
  );
  assert(mockAlerts.length === 1, "Exactly 1 alert stored in database");

  // Test 2.3: Idempotency & Duplicate Prevention - Repeated evaluation with same low stock
  const eval3: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval3.stockStatus === "LOW_STOCK" &&
      eval3.alert?.id === eval2.alert?.id &&
      eval3.actionTaken === "UNCHANGED",
    "Repeated evaluation at low stock does NOT create duplicate alert (action: UNCHANGED)"
  );
  assert(mockAlerts.length === 1, "Alert count remains 1 after repeated query");

  // Test 2.4: Escalation to OUT_OF_STOCK - Stock drops to 0
  mockInventoryRecords["inv-1"].physicalQuantity = 0;
  const eval4: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval4.stockStatus === "OUT_OF_STOCK" &&
      eval4.alert !== null &&
      eval4.alert.alertType === InventoryAlertType.OUT_OF_STOCK &&
      eval4.alert.status === InventoryAlertStatus.ACTIVE &&
      eval4.actionTaken === "ESCALATED",
    "Stock drops to 0: escalates previous LOW_STOCK alert to RESOLVED and creates OUT_OF_STOCK alert (action: ESCALATED)"
  );

  const prevAlert = mockAlerts.find((a) => a.id === eval2.alert?.id);
  assert(
    prevAlert?.status === InventoryAlertStatus.RESOLVED && prevAlert.resolvedAt !== null,
    "Previous LOW_STOCK alert was marked RESOLVED with timestamp upon escalation"
  );

  // Active alerts count in db: exactly 1 active alert
  const activeAlerts = mockAlerts.filter((a) => a.status === InventoryAlertStatus.ACTIVE);
  assert(activeAlerts.length === 1 && activeAlerts[0].alertType === InventoryAlertType.OUT_OF_STOCK, "Only 1 active alert in database (OUT_OF_STOCK)");

  // Test 2.5: Idempotency at OUT_OF_STOCK
  const eval5: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval5.stockStatus === "OUT_OF_STOCK" &&
      eval5.alert?.id === eval4.alert?.id &&
      eval5.actionTaken === "UNCHANGED",
    "Repeated evaluation at OUT_OF_STOCK does NOT duplicate (action: UNCHANGED)"
  );

  // Test 2.6: Partial replenishment (de-escalation) - Restocked to 3 (still below threshold 5)
  mockInventoryRecords["inv-1"].physicalQuantity = 3;
  const eval6: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval6.stockStatus === "LOW_STOCK" &&
      eval6.alert !== null &&
      eval6.alert.alertType === InventoryAlertType.LOW_STOCK &&
      eval6.actionTaken === "DE-ESCALATED",
    "Restocked to 3: de-escalates previous OUT_OF_STOCK alert to RESOLVED and creates LOW_STOCK alert (action: DE-ESCALATED)"
  );

  const outOfStockAlert = mockAlerts.find((a) => a.id === eval4.alert?.id);
  assert(
    outOfStockAlert?.status === InventoryAlertStatus.RESOLVED,
    "OUT_OF_STOCK alert was resolved during de-escalation"
  );

  // Test 2.7: Auto-resolution upon full restocking (stock = 15 > threshold 5)
  mockInventoryRecords["inv-1"].physicalQuantity = 15;
  const eval7: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval7.stockStatus === "IN_STOCK" && eval7.actionTaken === "RESOLVED",
    "Stock replenished to 15 (> threshold 5): auto-resolves active alert (action: RESOLVED)"
  );

  const lowStockAlert = mockAlerts.find((a) => a.id === eval6.alert?.id);
  assert(
    lowStockAlert?.status === InventoryAlertStatus.RESOLVED && lowStockAlert.resolvedAt !== null,
    "Active LOW_STOCK alert is now RESOLVED with non-null resolvedAt date"
  );

  const activeAfterRestock = mockAlerts.filter((a) => a.status === InventoryAlertStatus.ACTIVE);
  assert(activeAfterRestock.length === 0, "No active alerts remain in database after replenishment");

  // Test 2.8: Reserved stock driving item into low-stock
  mockInventoryRecords["inv-1"].physicalQuantity = 10;
  mockInventoryRecords["inv-1"].reservedQuantity = 7; // available = 10 - 7 = 3 <= 5
  const eval8: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval8.stockStatus === "LOW_STOCK" &&
      eval8.availableQuantity === 3 &&
      eval8.alert !== null &&
      eval8.actionTaken === "CREATED",
    "Physical 10 with 7 reserved gives 3 available: triggers LOW_STOCK alert based on available stock"
  );

  // Test 2.9: Releasing reservation restores available stock to 8 (> threshold 5)
  mockInventoryRecords["inv-1"].reservedQuantity = 2; // available = 10 - 2 = 8 > 5
  const eval9: AlertEvaluationResult = await evaluateInventoryAlert("inv-1", mockClient);
  assert(
    eval9.stockStatus === "IN_STOCK" &&
      eval9.availableQuantity === 8 &&
      eval9.actionTaken === "RESOLVED",
    "Releasing reserved units restores available stock: auto-resolves alert"
  );

  // Test 2.10: MADE_TO_ORDER products do not generate alerts
  const evalMto: AlertEvaluationResult = await evaluateInventoryAlert("inv-mto", mockClient);
  assert(
    evalMto.stockStatus === "MADE_TO_ORDER" &&
      evalMto.alert === null &&
      evalMto.actionTaken === "UNCHANGED",
    "MADE_TO_ORDER products are exempted: 0 alerts created"
  );

  // Test 2.11: Workspace alert sweep
  mockInventoryRecords["inv-1"].physicalQuantity = 1; // triggers low-stock on sweep
  mockInventoryRecords["inv-1"].reservedQuantity = 0;
  const sweep = await evaluateWorkspaceAlerts("tenant-alpha", mockClient);
  assert(
    sweep.totalEvaluated === 2 &&
      sweep.createdCount === 1 &&
      sweep.activeAlertsCount === 1,
    "Workspace sweep evaluates all items and accurately reports active, created, and resolved counts"
  );

  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${total - passed}`);
  console.log("==================================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runLowStockAlertTests().catch((err) => {
  console.error("Test execution error:", err);
  process.exit(1);
});

