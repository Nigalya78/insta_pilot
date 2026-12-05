import { apiClient } from "../../../services/api/client";

export type NotificationCategory =
  | "ALL"
  | "ORDERS"
  | "MESSAGES"
  | "INVENTORY"
  | "PAYMENTS"
  | "SYSTEM";

export interface NotificationItem {
  id: string;
  category: Exclude<NotificationCategory, "ALL">;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  isUnreadHint: boolean;
  entityType: "conversation" | "order" | "product" | "inventory" | "system";
  entityId: string;
  referenceLabel?: string;
}

export interface NotificationsFeedResponse {
  notifications: NotificationItem[];
  unreadHintCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

export const notificationsApi = {
  list: (
    slug: string,
    params: { category?: NotificationCategory; page?: number; limit?: number } = {}
  ) =>
    apiClient<NotificationsFeedResponse>(`/api/mobile/notifications/${slug}`, {
      method: "GET",
      params: {
        category: params.category && params.category !== "ALL" ? params.category : undefined,
        page: params.page || 1,
        limit: params.limit || 20,
      },
    }),

  registerDevice: (payload: {
    workspaceSlug?: string;
    deviceToken: string;
    platform: "ANDROID" | "IOS";
    deviceName?: string;
    appVersion?: string;
  }) =>
    apiClient<{ success: boolean; registeredId: string; platform: string }>(
      "/api/mobile/notifications/register",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  unregisterDevice: (deviceToken?: string | null) =>
    apiClient<{ success: boolean; removedCount: number }>(
      "/api/mobile/notifications/register",
      {
        method: "DELETE",
        body: JSON.stringify(deviceToken ? { deviceToken } : {}),
      }
    ),
};
