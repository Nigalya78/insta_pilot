/**
 * Mobile Customers API Endpoints
 */

import { apiClient } from "./client";
import { MobileCustomer } from "../../types";

export const customersApi = {
  list: (slug: string, params?: { search?: string }) =>
    apiClient<{ customers: MobileCustomer[] }>(`/api/workspaces/${slug}/customers`, {
      method: "GET",
      params,
    }),

  getById: (slug: string, id: string) =>
    apiClient<{ customer: MobileCustomer }>(`/api/workspaces/${slug}/customers/${id}`, {
      method: "GET",
    }),
};

