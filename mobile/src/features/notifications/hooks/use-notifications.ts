import { useMemo } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  notificationsApi,
  NotificationCategory,
  NotificationItem,
} from "../services/notifications-api";
import { useWorkspaceStore } from "../../../stores/workspace-store";
import { usePreferencesStore } from "../../../stores/preferences-store";

export function useInfiniteNotifications(category: NotificationCategory = "ALL") {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  return useInfiniteQuery({
    queryKey: ["mobile_notifications", slug, category],
    queryFn: ({ pageParam = 1 }) =>
      notificationsApi.list(slug!, {
        category,
        page: pageParam,
        limit: 20,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.hasNextPage ? lastPage.pagination.page + 1 : undefined,
    enabled: !!slug,
  });
}

const EMPTY_READ_IDS: string[] = [];

export function useNotificationUnreadCount() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);
  const readNotificationIds = usePreferencesStore((s) => s.readNotificationIds);
  const readIds = slug ? readNotificationIds[slug] || EMPTY_READ_IDS : EMPTY_READ_IDS;

  const query = useQuery({
    queryKey: ["mobile_notifications_badge", slug],
    queryFn: () => notificationsApi.list(slug!, { category: "ALL", page: 1, limit: 30 }),
    enabled: !!slug,
    staleTime: 1000 * 30,
  });

  const unreadCount = useMemo(() => {
    const items = query.data?.notifications || [];
    return items.filter((item) => item.isUnreadHint && !readIds.includes(item.id)).length;
  }, [query.data, readIds]);

  return {
    unreadCount,
    refetch: query.refetch,
  };
}

export function getNotificationTargetRoute(item: NotificationItem): string | null {
  if (!item.entityId) return null;

  switch (item.entityType) {
    case "conversation":
      return `/chat/${item.entityId}`;
    case "order":
      return `/order/${item.entityId}`;
    case "product":
      return `/product/${item.entityId}`;
    case "inventory":
      return "/inventory/alerts";
    default:
      return null;
  }
}
