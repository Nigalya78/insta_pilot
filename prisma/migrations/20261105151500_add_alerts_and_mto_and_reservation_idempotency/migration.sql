-- AlterTable inventory add Made-to-Order columns
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "productionDurationDays" INTEGER DEFAULT 3;
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "preparationBufferDays" INTEGER DEFAULT 0;
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "weekendsCountAsWorkingDays" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "requiresManualApproval" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "isAcceptingOrders" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "inventory" ADD COLUMN IF NOT EXISTS "productionNotes" TEXT;

-- AlterTable inventory_reservations add idempotencyKey
ALTER TABLE "inventory_reservations" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_reservations_tenantId_idempotencyKey_key" ON "inventory_reservations"("tenantId", "idempotencyKey");

-- CreateEnum InventoryAlertType
DO $$ BEGIN
  CREATE TYPE "InventoryAlertType" AS ENUM ('LOW_STOCK', 'OUT_OF_STOCK');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum InventoryAlertStatus
DO $$ BEGIN
  CREATE TYPE "InventoryAlertStatus" AS ENUM ('ACTIVE', 'RESOLVED', 'ACKNOWLEDGED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable inventory_alerts
CREATE TABLE IF NOT EXISTS "inventory_alerts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "alertType" "InventoryAlertType" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "InventoryAlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "inventory_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inventory_alerts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "inventory_alerts_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "inventory"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes for inventory_alerts
CREATE INDEX IF NOT EXISTS "inventory_alerts_tenantId_idx" ON "inventory_alerts"("tenantId");
CREATE INDEX IF NOT EXISTS "inventory_alerts_inventoryId_idx" ON "inventory_alerts"("inventoryId");
CREATE INDEX IF NOT EXISTS "inventory_alerts_tenantId_inventoryId_idx" ON "inventory_alerts"("tenantId", "inventoryId");
CREATE INDEX IF NOT EXISTS "inventory_alerts_tenantId_status_idx" ON "inventory_alerts"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "inventory_alerts_tenantId_alertType_status_idx" ON "inventory_alerts"("tenantId", "alertType", "status");
CREATE INDEX IF NOT EXISTS "inventory_alerts_createdAt_idx" ON "inventory_alerts"("createdAt");

