/**
 * Mobile Orders API Endpoints
 */

import { apiClient } from "./client";
import { MobileOrder } from "../../types";

export const ordersApi = {
  list: (slug: string, params?: { status?: string; search?: string }) =>
    apiClient<{ orders: MobileOrder[] }>(`/api/workspaces/${slug}/orders`, {
      method: "GET",
      params,
    }),

  getById: (slug: string, id: string) =>
    apiClient<any>(`/api/workspaces/${slug}/orders/${id}`, {
      method: "GET",
    }),

  updateStatus: (slug: string, id: string, targetStatus: string) =>
    apiClient(`/api/workspaces/${slug}/orders/${id}/transition`, {
      method: "POST",
      body: JSON.stringify({ targetStatus }),
    }),
};

