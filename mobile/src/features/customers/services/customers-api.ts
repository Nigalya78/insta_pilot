import { apiClient } from "../../../services/api/client";
import {
  CustomerAddressItem,
  CustomerDetailItem,
  CustomerOrderSummaryItem,
  ListCustomersResponse,
} from "../types";

export const customersFeatureApi = {
  list: (
    slug: string,
    params?: { search?: string; page?: number; limit?: number }
  ) =>
    apiClient<ListCustomersResponse>(`/api/workspaces/${slug}/customers`, {
      method: "GET",
      params,
    }),

  getById: (slug: string, customerId: string) =>
    apiClient<CustomerDetailItem>(
      `/api/workspaces/${slug}/customers/${customerId}`,
      {
        method: "GET",
      }
    ),

  create: (
    slug: string,
    payload: {
      name: string;
      phone?: string | null;
      email?: string | null;
      notes?: string | null;
    }
  ) =>
    apiClient<{ message: string; customer: CustomerDetailItem }>(
      `/api/workspaces/${slug}/customers`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getAddresses: (slug: string, customerId: string) =>
    apiClient<{ addresses: CustomerAddressItem[] }>(
      `/api/workspaces/${slug}/customers/${customerId}/addresses`,
      { method: "GET" }
    ),

  addAddress: (
    slug: string,
    customerId: string,
    payload: {
      label?: string | null;
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      city: string;
      state: string;
      pincode: string;
      country?: string;
      isDefault?: boolean;
    }
  ) =>
    apiClient<{ message: string; address: CustomerAddressItem }>(
      `/api/workspaces/${slug}/customers/${customerId}/addresses`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getOrders: (slug: string, customerId: string) =>
    apiClient<{ orders: CustomerOrderSummaryItem[] }>(
      `/api/workspaces/${slug}/customers/${customerId}/orders`,
      { method: "GET" }
    ),
};
