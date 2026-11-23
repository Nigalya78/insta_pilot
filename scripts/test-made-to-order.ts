import {
  calculateEstimatedDates,
  addWorkingDays,
  isWeekendInTimezone,
  validateMadeToOrderForNewOrder,
  madeToOrderConfigSchema,
} from "../src/lib/inventory/made-to-order";
import { ZodError } from "zod";

async function runMadeToOrderTests() {
  console.log("==================================================================");
  console.log("     InstaPilot V1 Made-to-Order Configuration & Estimator        ");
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
  // TASK 1 & 4: Schema & Input Validation
  // =========================================================================
  console.log("--- Task 1 & 4: Schema & Input Validation ---");

  // Valid defaults
  const validDefault = madeToOrderConfigSchema.parse({});
  assert(
    validDefault.productionDurationDays === 3 &&
      validDefault.preparationBufferDays === 0 &&
      validDefault.weekendsCountAsWorkingDays === false &&
      validDefault.requiresManualApproval === false &&
      validDefault.isAcceptingOrders === true,
    "Default made-to-order configuration applies 3 days duration, 0 buffer, weekends off, no approval, accepting orders"
  );

  // Invalid duration: 0 days
  let durationZeroCaught = false;
  try {
    madeToOrderConfigSchema.parse({ productionDurationDays: 0 });
  } catch (err) {
    if (err instanceof ZodError) durationZeroCaught = true;
  }
  assert(durationZeroCaught, "Rejects production duration of 0 days (minimum 1 day required)");

  // Invalid duration: negative
  let negativeDurationCaught = false;
  try {
    madeToOrderConfigSchema.parse({ productionDurationDays: -5 });
  } catch (err) {
    if (err instanceof ZodError) negativeDurationCaught = true;
  }
  assert(negativeDurationCaught, "Rejects negative production duration");

  // Invalid buffer: negative
  let negativeBufferCaught = false;
  try {
    madeToOrderConfigSchema.parse({ preparationBufferDays: -2 });
  } catch (err) {
    if (err instanceof ZodError) negativeBufferCaught = true;
  }
  assert(negativeBufferCaught, "Rejects negative preparation buffer");

  // Valid custom configuration
  const customConfig = madeToOrderConfigSchema.parse({
    productionDurationDays: 7,
    preparationBufferDays: 2,
    weekendsCountAsWorkingDays: true,
    requiresManualApproval: true,
    isAcceptingOrders: false,
    productionNotes: "Custom embroidery requires sourcing threads",
  });
  assert(
    customConfig.productionDurationDays === 7 &&
      customConfig.preparationBufferDays === 2 &&
      customConfig.weekendsCountAsWorkingDays === true &&
      customConfig.requiresManualApproval === true &&
      customConfig.isAcceptingOrders === false &&
      Boolean(customConfig.productionNotes?.includes("Custom embroidery")),
    "Validates and parses complete custom made-to-order configuration"
  );

  // =========================================================================
  // TASK 2: Weekend Handling & Date Calculations
  // =========================================================================
  console.log("\n--- Task 2: Weekend Handling & Working Days Calculations ---");

  // Wednesday Nov 4, 2026, 10:00 AM UTC
  const wednesday = new Date("2026-11-04T10:00:00.000Z");

  // Test 1: 3 working days with weekends EXCLUDED
  // Wed + 1 = Thu (Nov 5)
  // Wed + 2 = Fri (Nov 6)
  // Sat (Nov 7) skipped, Sun (Nov 8) skipped
  // Wed + 3 = Mon (Nov 9)
  const threeWorkingDays = addWorkingDays(wednesday, 3, "UTC", false);
  const dayStr = threeWorkingDays.toISOString().split("T")[0];
  assert(
    dayStr === "2026-11-09",
    `Adding 3 working days from Wed Nov 4 skips Sat & Sun and completes on Mon Nov 9 (Got: ${dayStr})`
  );

  // Test 2: 3 days with weekends INCLUDED
  // Wed + 1 = Thu (Nov 5)
  // Wed + 2 = Fri (Nov 6)
  // Wed + 3 = Sat (Nov 7)
  const threeCalendarDays = addWorkingDays(wednesday, 3, "UTC", true);
  const calStr = threeCalendarDays.toISOString().split("T")[0];
  assert(
    calStr === "2026-11-07",
    `Adding 3 working days with weekends counted completes on Sat Nov 7 (Got: ${calStr})`
  );

  // =========================================================================
  // TASK 2: Buffer Handling & Distinct Estimates
  // =========================================================================
  console.log("\n--- Task 2: Buffer Handling & Distinct Estimates ---");

  // Production 3 days + Buffer 2 days (weekends excluded)
  // Prod Completion: Mon Nov 9
  // Buffer 1: Tue Nov 10
  // Buffer 2: Wed Nov 11 -> Dispatch Date: Nov 11
  const estimateWithBuffer = calculateEstimatedDates({
    startDate: wednesday,
    productionDurationDays: 3,
    preparationBufferDays: 2,
    weekendsCountAsWorkingDays: false,
    timezone: "UTC",
  });

  const prodCompletionDate = estimateWithBuffer.estimatedProductionCompletion.split("T")[0];
  const dispatchDate = estimateWithBuffer.estimatedDispatch.split("T")[0];

  assert(
    prodCompletionDate === "2026-11-09",
    `Estimated production completion is strictly Mon Nov 9 (Got: ${prodCompletionDate})`
  );
  assert(
    dispatchDate === "2026-11-11",
    `Estimated dispatch date accounts for 2 buffer days and lands on Wed Nov 11 (Got: ${dispatchDate})`
  );

  // Clearly distinguishes estimated customer delivery
  assert(
    estimateWithBuffer.estimatedCustomerDelivery === null &&
      Boolean(estimateWithBuffer.deliveryDisclaimer.includes("requires courier transit configuration")),
    "Estimated customer delivery is strictly null with explicit disclaimer (courier delivery estimates not invented)"
  );

  // Zero buffer test
  const estimateZeroBuffer = calculateEstimatedDates({
    startDate: wednesday,
    productionDurationDays: 2,
    preparationBufferDays: 0,
    weekendsCountAsWorkingDays: false,
    timezone: "UTC",
  });
  assert(
    estimateZeroBuffer.estimatedProductionCompletion === estimateZeroBuffer.estimatedDispatch,
    "When preparation buffer is 0, estimated dispatch equals estimated production completion"
  );

  // =========================================================================
  // TASK 2: Timezone Handling
  // =========================================================================
  console.log("\n--- Task 2: Timezone Handling ---");

  // Friday night in New York is already Saturday morning in Kolkata!
  // Friday 2026-11-06 21:00 UTC = Saturday 2026-11-07 02:30 IST
  const lateFridayUtc = new Date("2026-11-06T21:00:00.000Z");

  const isWeekendKolkata = isWeekendInTimezone(lateFridayUtc, "Asia/Kolkata");
  const isWeekendNewYork = isWeekendInTimezone(lateFridayUtc, "America/New_York");

  assert(
    isWeekendKolkata === true && isWeekendNewYork === false,
    "Correctly evaluates weekend boundaries based on the seller's specific business timezone (Sat in Kolkata vs Fri in New York)"
  );

  // =========================================================================
  // TASK 4: Inactive Products & Manual Approval Order Validation
  // =========================================================================
  console.log("\n--- Task 4: Inactive Products & Manual Approval ---");

  // Active made-to-order item
  const activeOrderCheck = validateMadeToOrderForNewOrder({
    trackingMode: "MADE_TO_ORDER",
    isAcceptingOrders: true,
    requiresManualApproval: false,
  });
  assert(
    activeOrderCheck.canAcceptOrder === true && activeOrderCheck.requiresApproval === false,
    "Active made-to-order item accepts orders without approval requirement"
  );

  // Inactive made-to-order item
  const pausedOrderCheck = validateMadeToOrderForNewOrder({
    trackingMode: "MADE_TO_ORDER",
    isAcceptingOrders: false,
    requiresManualApproval: false,
  });
  assert(
    pausedOrderCheck.canAcceptOrder === false && Boolean(pausedOrderCheck.reason?.includes("not accepting new orders")),
    "Inactive made-to-order item strictly blocks new orders"
  );

  // Item requiring manual approval
  const approvalOrderCheck = validateMadeToOrderForNewOrder({
    trackingMode: "MADE_TO_ORDER",
    isAcceptingOrders: true,
    requiresManualApproval: true,
  });
  assert(
    approvalOrderCheck.canAcceptOrder === true && approvalOrderCheck.requiresApproval === true,
    "Item flagged with requiresManualApproval accepts orders but tags them for seller review"
  );

  // Standard tracked product is not blocked
  const standardProductCheck = validateMadeToOrderForNewOrder({
    trackingMode: "TRACK_QUANTITY",
    isAcceptingOrders: false, // flag only applies to MTO
  });
  assert(
    standardProductCheck.canAcceptOrder === true,
    "Physical tracked product is unaffected by made-to-order order acceptance flags"
  );

  // Summary
  console.log("\n==================================================================");
  console.log(`Made-to-Order Test Results: ${passed} / ${total} Passed`);
  console.log("==================================================================\n");

  if (passed !== total) process.exit(1);
}

runMadeToOrderTests().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
