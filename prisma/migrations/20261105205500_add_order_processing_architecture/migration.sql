-- CreateEnum OrderSource
DO $$ BEGIN
  CREATE TYPE "OrderSource" AS ENUM ('MANUAL', 'INSTAGRAM', 'WEBSITE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum OrderStatus
DO $$ BEGIN
  CREATE TYPE "OrderStatus" AS ENUM (
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED',
    'PROCESSING',
    'READY_TO_SHIP',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum PaymentStatus
DO $$ BEGIN
  CREATE TYPE "PaymentStatus" AS ENUM (
    'UNPAID',
    'PENDING',
    'PAID',
    'FAILED',
    'PARTIALLY_REFUNDED',
    'REFUNDED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable customers
CREATE TABLE IF NOT EXISTS "customers" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customers_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes for customers
CREATE INDEX IF NOT EXISTS "customers_tenantId_idx" ON "customers"("tenantId");
CREATE INDEX IF NOT EXISTS "customers_tenantId_email_idx" ON "customers"("tenantId", "email");
CREATE INDEX IF NOT EXISTS "customers_tenantId_phone_idx" ON "customers"("tenantId", "phone");
CREATE INDEX IF NOT EXISTS "customers_tenantId_name_idx" ON "customers"("tenantId", "name");

-- CreateTable customer_addresses
CREATE TABLE IF NOT EXISTS "customer_addresses" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'IN',
    "pincode" TEXT NOT NULL,
    "addressType" TEXT DEFAULT 'SHIPPING',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customer_addresses_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "customer_addresses_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes for customer_addresses
CREATE INDEX IF NOT EXISTS "customer_addresses_tenantId_idx" ON "customer_addresses"("tenantId");
CREATE INDEX IF NOT EXISTS "customer_addresses_customerId_idx" ON "customer_addresses"("customerId");
CREATE INDEX IF NOT EXISTS "customer_addresses_tenantId_customerId_idx" ON "customer_addresses"("tenantId", "customerId");
CREATE INDEX IF NOT EXISTS "customer_addresses_tenantId_pincode_idx" ON "customer_addresses"("tenantId", "pincode");

-- CreateTable orders
CREATE TABLE IF NOT EXISTS "orders" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "customerId" TEXT,
    "source" "OrderSource" NOT NULL DEFAULT 'MANUAL',
    "orderStatus" "OrderStatus" NOT NULL DEFAULT 'DRAFT',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shippingAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "customerNote" TEXT,
    "internalNote" TEXT,
    "deliveryAddressSnapshot" JSONB NOT NULL,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "orders_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Unique constraints and indexes for orders
CREATE UNIQUE INDEX IF NOT EXISTS "orders_tenantId_orderNumber_key" ON "orders"("tenantId", "orderNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "orders_tenantId_idempotencyKey_key" ON "orders"("tenantId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "orders_tenantId_idx" ON "orders"("tenantId");
CREATE INDEX IF NOT EXISTS "orders_customerId_idx" ON "orders"("customerId");
CREATE INDEX IF NOT EXISTS "orders_tenantId_orderStatus_idx" ON "orders"("tenantId", "orderStatus");
CREATE INDEX IF NOT EXISTS "orders_tenantId_paymentStatus_idx" ON "orders"("tenantId", "paymentStatus");
CREATE INDEX IF NOT EXISTS "orders_tenantId_source_idx" ON "orders"("tenantId", "source");
CREATE INDEX IF NOT EXISTS "orders_tenantId_createdAt_idx" ON "orders"("tenantId", "createdAt");

-- CreateTable order_items
CREATE TABLE IF NOT EXISTS "order_items" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT,
    "variantId" TEXT,
    "productNameSnapshot" TEXT NOT NULL,
    "variantNameSnapshot" TEXT,
    "skuSnapshot" TEXT NOT NULL,
    "optionsSnapshot" JSONB DEFAULT '{}',
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_items_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "order_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "chk_order_item_quantity_positive" CHECK ("quantity" > 0)
);

-- Indexes for order_items
CREATE INDEX IF NOT EXISTS "order_items_tenantId_idx" ON "order_items"("tenantId");
CREATE INDEX IF NOT EXISTS "order_items_orderId_idx" ON "order_items"("orderId");
CREATE INDEX IF NOT EXISTS "order_items_productId_idx" ON "order_items"("productId");
CREATE INDEX IF NOT EXISTS "order_items_variantId_idx" ON "order_items"("variantId");
CREATE INDEX IF NOT EXISTS "order_items_tenantId_skuSnapshot_idx" ON "order_items"("tenantId", "skuSnapshot");

-- CreateTable order_status_history
CREATE TABLE IF NOT EXISTS "order_status_history" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "previousStatus" "OrderStatus",
    "newStatus" "OrderStatus" NOT NULL,
    "note" TEXT,
    "changedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_status_history_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_status_history_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes for order_status_history
CREATE INDEX IF NOT EXISTS "order_status_history_tenantId_idx" ON "order_status_history"("tenantId");
CREATE INDEX IF NOT EXISTS "order_status_history_orderId_idx" ON "order_status_history"("orderId");
CREATE INDEX IF NOT EXISTS "order_status_history_tenantId_orderId_idx" ON "order_status_history"("tenantId", "orderId");
CREATE INDEX IF NOT EXISTS "order_status_history_createdAt_idx" ON "order_status_history"("createdAt");

-- CreateTable order_payments
CREATE TABLE IF NOT EXISTS "order_payments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerPaymentId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethod" TEXT,
    "transactionReference" TEXT,
    "paidAt" TIMESTAMP(3),
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_payments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Indexes for order_payments
CREATE INDEX IF NOT EXISTS "order_payments_tenantId_idx" ON "order_payments"("tenantId");
CREATE INDEX IF NOT EXISTS "order_payments_orderId_idx" ON "order_payments"("orderId");
CREATE INDEX IF NOT EXISTS "order_payments_tenantId_orderId_idx" ON "order_payments"("tenantId", "orderId");
CREATE INDEX IF NOT EXISTS "order_payments_tenantId_provider_providerPaymentId_idx" ON "order_payments"("tenantId", "provider", "providerPaymentId");
CREATE INDEX IF NOT EXISTS "order_payments_tenantId_status_idx" ON "order_payments"("tenantId", "status");

-- CreateTable order_reservation_links
CREATE TABLE IF NOT EXISTS "order_reservation_links" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_reservation_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_reservation_links_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_reservation_links_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_reservation_links_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "order_reservation_links_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "inventory_reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "chk_order_reservation_link_quantity_positive" CHECK ("quantity" > 0)
);

-- Indexes for order_reservation_links
CREATE UNIQUE INDEX IF NOT EXISTS "order_reservation_links_orderItemId_reservationId_key" ON "order_reservation_links"("orderItemId", "reservationId");
CREATE INDEX IF NOT EXISTS "order_reservation_links_tenantId_idx" ON "order_reservation_links"("tenantId");
CREATE INDEX IF NOT EXISTS "order_reservation_links_orderId_idx" ON "order_reservation_links"("orderId");
CREATE INDEX IF NOT EXISTS "order_reservation_links_orderItemId_idx" ON "order_reservation_links"("orderItemId");
CREATE INDEX IF NOT EXISTS "order_reservation_links_reservationId_idx" ON "order_reservation_links"("reservationId");
CREATE INDEX IF NOT EXISTS "order_reservation_links_tenantId_reservationId_idx" ON "order_reservation_links"("tenantId", "reservationId");

