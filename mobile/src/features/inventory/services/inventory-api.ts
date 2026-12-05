import { apiClient } from "../../../services/api/client";
import {
  InventoryAlertsResponse,
  InventoryListResponse,
  InventoryMovementsResponse,
  InventorySummaryResponse,
  InventoryTrackingMode,
  StockAdjustmentType,
} from "../types";

export interface ListInventoryParams {
  search?: string;
  trackingMode?: InventoryTrackingMode;
  lowStock?: boolean;
  outOfStock?: boolean;
  page?: number;
  limit?: number;
}

export interface ListMovementsParams {
  inventoryId?: string;
  productId?: string;
  variantId?: string;
  movementType?: string;
  page?: number;
  limit?: number;
}

export interface StockAdjustmentPayload {
  inventoryId: string;
  adjustmentType: StockAdjustmentType;
  quantity: number;
  reason: string;
}

export const inventoryFeatureApi = {
  list: (slug: string, params?: ListInventoryParams) =>
    apiClient<InventoryListResponse>(`/api/workspaces/${slug}/inventory`, {
      method: "GET",
      params: params as Record<string, string | number | boolean | undefined>,
    }),

  getSummary: (slug: string) =>
    apiClient<InventorySummaryResponse>(`/api/workspaces/${slug}/inventory/summary`, {
      method: "GET",
    }),

  adjustStock: (slug: string, payload: StockAdjustmentPayload) =>
    apiClient<{ message: string }>(`/api/workspaces/${slug}/inventory/adjust`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMovements: (slug: string, params?: ListMovementsParams) =>
    apiClient<InventoryMovementsResponse>(`/api/workspaces/${slug}/inventory/movements`, {
      method: "GET",
      params: params as Record<string, string | number | boolean | undefined>,
    }),

  getAlerts: (slug: string, params?: { status?: string; page?: number; limit?: number }) =>
    apiClient<InventoryAlertsResponse>(`/api/workspaces/${slug}/inventory/alerts`, {
      method: "GET",
      params,
    }),
};
