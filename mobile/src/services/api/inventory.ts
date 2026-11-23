/**
 * Mobile Inventory API Endpoints
 */

import { apiClient } from "./client";
import { MobileInventoryItem } from "../../types";

export const inventoryApi = {
  list: (slug: string) =>
    apiClient<{ inventory: MobileInventoryItem[] }>(`/api/workspaces/${slug}/inventory`, {
      method: "GET",
    }),

  getAlerts: (slug: string) =>
    apiClient<{ alerts: Array<{ id: string; sku: string; currentQuantity: number; status: string }> }>(
      `/api/workspaces/${slug}/inventory/alerts`,
      { method: "GET" }
    ),
};

