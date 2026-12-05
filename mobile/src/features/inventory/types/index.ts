export type InventoryTrackingMode = "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";

export type StockAdjustmentType =
  | "ADD"
  | "REMOVE"
  | "CORRECTION"
  | "DAMAGED"
  | "RETURN";

export interface InventoryListItem {
  id: string;
  productId: string;
  variantId?: string | null;
  productName: string;
  productSlug?: string;
  category?: string;
  variantName?: string | null;
  sku: string;
  trackingMode: InventoryTrackingMode;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number | null;
  allowBackorders?: boolean;
  isLowStock: boolean;
  isOutOfStock?: boolean;
  updatedAt: string;
}

export interface InventoryListResponse {
  items: InventoryListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface InventorySummaryResponse {
  totalTrackedItems: number;
  totalPhysicalStock: number;
  totalReservedStock: number;
  totalAvailableStock: number;
  lowStockCount: number;
  outOfStockCount: number;
  byTrackingMode: {
    TRACK_QUANTITY: number;
    MADE_TO_ORDER: number;
    NOT_TRACKED: number;
  };
}

export interface InventoryMovementItem {
  id: string;
  inventoryId: string;
  movementType: string;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason?: string | null;
  reference?: string | null;
  performedByName?: string | null;
  createdAt: string;
  inventory?: {
    id: string;
    productId: string;
    variantId?: string | null;
    trackingMode: InventoryTrackingMode;
    product?: {
      id: string;
      name: string;
      category?: string;
    };
    variant?: {
      id: string;
      sku: string;
      variantName: string;
    } | null;
  };
}

export interface InventoryMovementsResponse {
  movements: InventoryMovementItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface InventoryAlertItem {
  id: string;
  inventoryId: string;
  alertType: "LOW_STOCK" | "OUT_OF_STOCK";
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";
  currentQuantity: number;
  thresholdQuantity: number;
  productName?: string;
  variantName?: string | null;
  sku?: string;
  productId?: string;
  createdAt: string;
  inventory?: {
    id: string;
    productId: string;
    product?: { id: string; name: string };
    variant?: { id: string; variantName: string; sku: string } | null;
  };
}

export interface InventoryAlertsResponse {
  alerts: InventoryAlertItem[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
