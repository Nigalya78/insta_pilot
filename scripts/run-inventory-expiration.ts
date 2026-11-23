import { processReservationExpirations } from "../src/lib/inventory/expiration-worker";

async function main() {
  console.log("==================================================================");
  console.log("     InstaPilot Background Inventory Expiration Worker CLI        ");
  console.log("==================================================================\n");

  const startTime = Date.now();

  try {
    const result = await processReservationExpirations({
      batchSize: 50,
      maxBatches: 20,
      logger: (msg, meta) => {
        if (meta) {
          console.log(`[Worker] ${msg} ->`, meta);
        } else {
          console.log(`[Worker] ${msg}`);
        }
      },
    });

    console.log("\n---------------- Execution Summary ----------------");
    console.log(`Checked Reservations:    ${result.checkedCount}`);
    console.log(`Expired & Restored:      ${result.expiredCount}`);
    console.log(`Skipped (Active/Valid):  ${result.skippedCount}`);
    console.log(`Batches Processed:       ${result.batchesProcessed}`);
    console.log(`Remaining Backlog:       ${result.hasMore ? "YES (more items to process)" : "NO (backlog clear)"}`);
    console.log(`Errors Encountered:      ${result.errors.length}`);
    console.log(`Total Duration:          ${Date.now() - startTime}ms`);
    console.log("---------------------------------------------------\n");

    if (result.errors.length > 0) {
      console.warn("Encountered errors on some reservations:", result.errors);
      process.exit(1);
    }

    process.exit(0);
  } catch (err) {
    console.error("Fatal failure in inventory expiration runner:", err);
    process.exit(1);
  }
}

main();

