/**
 * Mobile Products API Endpoints
 */

import { apiClient } from "./client";
import { MobileProduct } from "../../types";

export const productsApi = {
  list: (slug: string, params?: { search?: string }) =>
    apiClient<{ products: MobileProduct[] }>(`/api/workspaces/${slug}/products`, {
      method: "GET",
      params,
    }),

  getById: (slug: string, id: string) =>
    apiClient<{ product: MobileProduct }>(`/api/workspaces/${slug}/products/${id}`, {
      method: "GET",
    }),
};

