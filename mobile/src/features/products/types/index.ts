export type ProductStatus = "ACTIVE" | "DRAFT" | "ARCHIVED";
export type ProductType = "STANDARD" | "MADE_TO_ORDER" | "DIGITAL" | "BUNDLE";
export type InventoryTrackingMode = "TRACK_QUANTITY" | "MADE_TO_ORDER" | "NOT_TRACKED";

export interface ProductInventorySnapshot {
  id: string;
  trackingMode: InventoryTrackingMode;
  physicalQuantity: number;
  reservedQuantity: number;
  lowStockThreshold: number | null;
  allowBackorders?: boolean;
  productionDurationDays?: number | null;
  preparationBufferDays?: number | null;
  isAcceptingOrders?: boolean;
}

export interface ProductVariantItem {
  id: string;
  sku: string;
  variantName: string;
  options: Record<string, unknown>;
  price: string;
  compareAtPrice?: string | null;
  costPrice?: string | null;
  barcode?: string | null;
  isActive: boolean;
  inventory?: ProductInventorySnapshot | null;
}

export interface ProductImageItem {
  id: string;
  imageUrl: string;
  storageKey: string;
  altText?: string | null;
  displayOrder: number;
  isPrimary: boolean;
  variantId?: string | null;
}

export interface ProductItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  category: string;
  brand?: string | null;
  productType: ProductType;
  status: ProductStatus;
  attributes?: Record<string, unknown>;
  variants: ProductVariantItem[];
  inventory?: ProductInventorySnapshot[];
  images: ProductImageItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListProductsResponse {
  products: ProductItem[];
  pagination: ProductPagination;
}

export interface ListProductsParams {
  status?: ProductStatus;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
  excludeArchived?: boolean;
}
