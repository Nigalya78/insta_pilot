import { apiClient } from "../../../services/api/client";
import {
  DeliveryAddressSnapshot,
  ListOrdersResponse,
  OrderDetailItem,
  OrderPaymentsResponse,
  OrderPricingPreviewResponse,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../types";

export interface ListOrdersParams {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  search?: string;
  customerId?: string;
  page?: number;
  limit?: number;
}

export interface CreateOrderPayload {
  customerId?: string;
  customer?: {
    name: string;
    phone?: string | null;
    email?: string | null;
  };
  customerAddressId?: string;
  deliveryAddress?: DeliveryAddressSnapshot;
  items: Array<{
    productId: string;
    variantId: string;
    quantity: number;
  }>;
  source?: "MANUAL" | "INSTAGRAM_DM";
  discountAmount?: string;
  shippingAmount?: string;
  customerNote?: string | null;
  idempotencyKey?: string;
  reserveStock?: boolean;
}

export const ordersFeatureApi = {
  list: (slug: string, params?: ListOrdersParams) =>
    apiClient<ListOrdersResponse>(`/api/workspaces/${slug}/orders`, {
      method: "GET",
      params: params as Record<string, string | number | boolean | undefined>,
    }),

  getById: (slug: string, orderId: string) =>
    apiClient<OrderDetailItem>(`/api/workspaces/${slug}/orders/${orderId}`, {
      method: "GET",
    }),

  getAllowedTransitions: (slug: string, orderId: string) =>
    apiClient<{
      orderId: string;
      currentStatus: OrderStatus;
      allowedTransitions: OrderStatus[];
    }>(`/api/workspaces/${slug}/orders/${orderId}/transitions`, {
      method: "GET",
    }),

  transitionStatus: (
    slug: string,
    orderId: string,
    targetStatus: OrderStatus,
    options?: { reason?: string; note?: string }
  ) =>
    apiClient(`/api/workspaces/${slug}/orders/${orderId}/transition`, {
      method: "POST",
      body: JSON.stringify({
        targetStatus,
        reason: options?.reason,
        note: options?.note,
      }),
    }),

  previewPricing: (
    slug: string,
    payload: {
      items: Array<{ productId: string; variantId: string; quantity: number }>;
      discountAmount?: string;
      shippingAmount?: string;
    }
  ) =>
    apiClient<OrderPricingPreviewResponse>(
      `/api/workspaces/${slug}/orders/preview`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  createOrder: (slug: string, payload: CreateOrderPayload) =>
    apiClient<{ message: string; order: OrderDetailItem }>(
      `/api/workspaces/${slug}/orders`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getPayments: (slug: string, orderId: string) =>
    apiClient<OrderPaymentsResponse>(
      `/api/workspaces/${slug}/orders/${orderId}/payments`,
      {
        method: "GET",
      }
    ),

  recordPayment: (
    slug: string,
    orderId: string,
    payload: {
      amount: string;
      paymentMethod: PaymentMethod;
      transactionReference?: string | null;
      note?: string | null;
    }
  ) =>
    apiClient(`/api/workspaces/${slug}/orders/${orderId}/payments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  recordRefund: (
    slug: string,
    orderId: string,
    paymentId: string,
    payload: {
      amount: string;
      reason: string;
      refundReference?: string | null;
    }
  ) =>
    apiClient(
      `/api/workspaces/${slug}/orders/${orderId}/payments/${paymentId}/refund`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
};
