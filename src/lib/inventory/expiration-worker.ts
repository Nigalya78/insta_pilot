import { prisma } from "@/lib/prisma";
import {
  ReservationStatus,
  InventoryMovementType,
  type Prisma,
} from "@prisma/client";
import { evaluateInventoryAlert } from "./alert";

export interface ExpirationWorkerOptions {
  tenantId?: string;
  batchSize?: number;
  maxBatches?: number;
  now?: Date;
  logger?: (message: string, meta?: Record<string, unknown>) => void;
}

export interface ExpirationWorkerResult {
  checkedCount: number;
  expiredCount: number;
  skippedCount: number;
  batchesProcessed: number;
  hasMore: boolean;
  durationMs: number;
  expiredReservationIds: string[];
  errors: Array<{ reservationId: string; error: string }>;
}

type DatabaseClient = Prisma.TransactionClient | typeof prisma;

/**
 * Standard sanitized non-PII logger
 */
function defaultLogger(message: string, meta?: Record<string, unknown>) {
  if (process.env.NODE_ENV !== "test") {
    if (meta) {
      console.log(`[InventoryExpirationWorker] ${message}`, JSON.stringify(meta));
    } else {
      console.log(`[InventoryExpirationWorker] ${message}`);
    }
  }
}

/**
 * TASK 1 & 2: Reliable Background Reservation Expiration Service
 * 
 * - Finds reservations where status = RESERVED and expiresAt <= now.
 * - Safely batches execution to prevent serverless timeout.
 * - Ensures transaction safety:
 *     - An already COMMITTED reservation cannot expire.
 *     - An already RELEASED reservation cannot expire again.
 *     - Repeated/duplicate runs do not duplicate movements or deductions.
 *     - Quantities and statuses remain consistent even on concurrent modifications.
 * - Safe error handling: individual record failure does not abort the batch.
 * - Non-PII structured logging.
 */
export async function processReservationExpirations(
  options: ExpirationWorkerOptions = {},
  client: DatabaseClient = prisma
): Promise<ExpirationWorkerResult> {
  const startTime = Date.now();
  const now = options.now ?? new Date();
  const batchSize = Math.max(1, Math.min(500, options.batchSize ?? 50));
  const maxBatches = Math.max(1, Math.min(100, options.maxBatches ?? 10));
  const log = options.logger ?? defaultLogger;

  let checkedCount = 0;
  let expiredCount = 0;
  let skippedCount = 0;
  let batchesProcessed = 0;
  let hasMore = false;
  const expiredReservationIds: string[] = [];
  const errors: Array<{ reservationId: string; error: string }> = [];

  log("Starting inventory reservation expiration run", {
    batchSize,
    maxBatches,
    tenantScope: options.tenantId ? "SPECIFIC_TENANT" : "ALL_TENANTS",
    effectiveTime: now.toISOString(),
  });

  for (let batchIndex = 0; batchIndex < maxBatches; batchIndex++) {
    // 1. Query next batch of expired RESERVED records
    const staleReservations = await client.inventoryReservation.findMany({
      where: {
        status: ReservationStatus.RESERVED,
        expiresAt: { lte: now },
        ...(options.tenantId ? { tenantId: options.tenantId } : {}),
      },
      take: batchSize,
      orderBy: { expiresAt: "asc" },
      include: {
        inventory: true,
      },
    });

    if (staleReservations.length === 0) {
      hasMore = false;
      break;
    }

    batchesProcessed++;

    // 2. Process each stale reservation in an isolated transaction
    for (const record of staleReservations) {
      checkedCount++;

      try {
        const executeTransaction = async (tx: Prisma.TransactionClient) => {
          // Re-fetch record inside transaction to guard against concurrent commits/releases
          const current = await tx.inventoryReservation.findUnique({
            where: { id: record.id },
            include: { inventory: true },
          });

          // State Machine Guard: If already committed, released, or expired, skip
          if (!current || current.status !== ReservationStatus.RESERVED) {
            return { action: "SKIPPED", reason: "STATUS_NOT_RESERVED" };
          }

          // Boundary Guard: If expiration was extended concurrently, skip
          if (current.expiresAt && current.expiresAt > now) {
            return { action: "SKIPPED", reason: "NOT_YET_EXPIRED" };
          }

          // Atomically restore stock: decrement reservedQuantity
          await tx.inventory.update({
            where: { id: current.inventoryId },
            data: {
              reservedQuantity: { decrement: current.quantity },
            },
          });

          // Update status to EXPIRED
          await tx.inventoryReservation.update({
            where: { id: current.id },
            data: {
              status: ReservationStatus.EXPIRED,
            },
          });

          // Record movement ledger entry
          await tx.inventoryMovement.create({
            data: {
              tenantId: current.tenantId,
              inventoryId: current.inventoryId,
              movementType: InventoryMovementType.ORDER_RELEASED,
              quantity: current.quantity,
              previousQuantity: current.inventory.physicalQuantity,
              newQuantity: current.inventory.physicalQuantity,
              referenceType: "EXPIRATION",
              referenceId: current.id,
              note: `Reservation ${current.id} expired automatically and stock was restored`,
              performedBy: "SYSTEM_EXPIRATION_WORKER",
            },
          });

          // Re-evaluate stock alerts
          await evaluateInventoryAlert(current.inventoryId, tx);

          return { action: "EXPIRED", id: current.id };
        };

        interface TransactionCapable {
          $transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
        }

        // If client is already a transaction client (e.g. in test runner), run directly; else prisma.$transaction
        const outcome = "$transaction" in client && typeof client.$transaction === "function"
          ? await (client as unknown as TransactionCapable).$transaction(executeTransaction)
          : await executeTransaction(client as Prisma.TransactionClient);

        if (outcome.action === "EXPIRED" && outcome.id) {
          expiredCount++;
          expiredReservationIds.push(outcome.id);
        } else {
          skippedCount++;
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        errors.push({ reservationId: record.id, error: errorMessage });
        log("Failed to process reservation expiration", {
          reservationId: record.id,
          error: errorMessage,
        });
      }
    }

    // If this batch returned fewer than batchSize, we have cleared the current backlog
    if (staleReservations.length < batchSize) {
      hasMore = false;
      break;
    }

    // If reached maxBatches and last batch was full, there are likely more records
    if (batchIndex === maxBatches - 1) {
      hasMore = true;
    }
  }

  const durationMs = Date.now() - startTime;

  log("Completed inventory reservation expiration run", {
    checkedCount,
    expiredCount,
    skippedCount,
    batchesProcessed,
    hasMore,
    errorsCount: errors.length,
    durationMs,
  });

  return {
    checkedCount,
    expiredCount,
    skippedCount,
    batchesProcessed,
    hasMore,
    durationMs,
    expiredReservationIds,
    errors,
  };
}

