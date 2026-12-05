import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  Bell,
  MessageSquare,
  ShoppingBag,
  AlertTriangle,
  CreditCard,
  Settings,
  CheckCheck,
  ChevronRight,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { useThemeColors } from "../src/theme/use-theme";
import { AppHeader } from "../src/components/AppHeader";
import { EmptyState } from "../src/components/EmptyState";
import {
  useInfiniteNotifications,
  getNotificationTargetRoute,
} from "../src/features/notifications/hooks/use-notifications";
import {
  NotificationCategory,
  NotificationItem,
} from "../src/features/notifications/services/notifications-api";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { usePreferencesStore } from "../src/stores/preferences-store";
import { useT } from "../src/i18n/translations";

type FilterKey = NotificationCategory | "UNREAD";

const FILTER_TABS: Array<{ key: FilterKey; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "UNREAD", label: "Unread" },
  { key: "ORDERS", label: "Orders" },
  { key: "MESSAGES", label: "Messages" },
  { key: "INVENTORY", label: "Inventory" },
  { key: "PAYMENTS", label: "Payments" },
  { key: "SYSTEM", label: "System" },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function CategoryIcon({ category }: { category: NotificationItem["category"] }) {
  switch (category) {
    case "MESSAGES":
      return <MessageSquare size={18} color={Colors.primary[600]} />;
    case "ORDERS":
      return <ShoppingBag size={18} color={Colors.emerald[600]} />;
    case "INVENTORY":
      return <AlertTriangle size={18} color={Colors.amber[600]} />;
    case "PAYMENTS":
      return <CreditCard size={18} color={Colors.indigo[600]} />;
    default:
      return <Settings size={18} color={Colors.slate[600]} />;
  }
}

const EMPTY_READ_IDS: string[] = [];

export default function NotificationsScreen() {
  const theme = useThemeColors();
  const t = useT();
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug) || "";
  const readNotificationIds = usePreferencesStore((s) => s.readNotificationIds);
  const readIds = slug ? readNotificationIds[slug] || EMPTY_READ_IDS : EMPTY_READ_IDS;
  const markRead = usePreferencesStore((s) => s.markNotificationRead);
  const markAllRead = usePreferencesStore((s) => s.markAllNotificationsRead);

  const [selectedFilter, setSelectedFilter] = useState<FilterKey>("ALL");
  const apiCategory: NotificationCategory =
    selectedFilter === "UNREAD" ? "ALL" : selectedFilter;

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteNotifications(apiCategory);

  const items = useMemo(() => {
    const flat = data?.pages.flatMap((p) => p.notifications) || [];
    if (selectedFilter === "UNREAD") {
      return flat.filter((n) => n.isUnreadHint && !readIds.includes(n.id));
    }
    return flat;
  }, [data, selectedFilter, readIds]);

  const unreadVisibleIds = useMemo(
    () =>
      items
        .filter((n) => n.isUnreadHint && !readIds.includes(n.id))
        .map((n) => n.id),
    [items, readIds]
  );

  const handleOpenItem = async (item: NotificationItem) => {
    if (slug) {
      await markRead(slug, item.id);
    }
    const route = getNotificationTargetRoute(item);
    if (route) {
      router.push(route as any);
    }
  };

  const handleMarkAllRead = async () => {
    if (!slug || items.length === 0) return;
    await markAllRead(
      slug,
      items.map((i) => i.id)
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader
        title={t("notifications.title")}
        showBack
        showWorkspaceBadge
        rightAction={
          unreadVisibleIds.length > 0 ? (
            <Pressable
              onPress={handleMarkAllRead}
              style={[styles.markAllBtn, { backgroundColor: theme.primarySoft }]}
              accessibilityLabel="Mark all notifications as read"
              accessibilityRole="button"
            >
              <CheckCheck size={14} color={theme.primary} />
              <Text style={[styles.markAllText, { color: theme.primary }]}>
                {t("notifications.markAllRead")}
              </Text>
            </Pressable>
          ) : null
        }
      />

      {/* Category Filter Bar */}
      <View style={[styles.filterBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTER_TABS}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.filterContent}
          renderItem={({ item }) => {
            const active = selectedFilter === item.key;
            return (
              <Pressable
                onPress={() => setSelectedFilter(item.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? "#ffffff" : theme.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {isLoading && !isRefetching ? (
        <View style={styles.skeletonWrap}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[
                styles.skeletonCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={[styles.skeletonLine, { width: "45%", backgroundColor: theme.surface }]} />
              <View style={[styles.skeletonLine, { width: "85%", marginTop: 8, backgroundColor: theme.surface }]} />
            </View>
          ))}
        </View>
      ) : isError ? (
        <View style={styles.centerWrap}>
          <Text style={[styles.errorTitle, { color: theme.text }]}>
            Unable to load notifications
          </Text>
          <Text style={[styles.errorSub, { color: theme.textMuted }]}>
            {error instanceof Error ? error.message : "Network error"}
          </Text>
          <Pressable onPress={() => refetch()} style={[styles.retryBtn, { backgroundColor: theme.primary }]}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={items.length === 0 ? styles.emptyContainer : styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={theme.primary}
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              icon={<Bell size={32} color={theme.textMuted} />}
              title={selectedFilter === "UNREAD" ? "All caught up" : "No notifications yet"}
              description={
                selectedFilter === "UNREAD"
                  ? "You have read all recent workspace notifications."
                  : "Incoming Instagram messages, orders, payments, and stock alerts will appear here."
              }
            />
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 16 }} color={theme.primary} />
            ) : undefined
          }
          renderItem={({ item }) => {
            const isUnread = item.isUnreadHint && !readIds.includes(item.id);
            const targetRoute = getNotificationTargetRoute(item);

            return (
              <Pressable
                onPress={() => handleOpenItem(item)}
                style={({ pressed }) => [
                  styles.card,
                  {
                    backgroundColor: theme.card,
                    borderColor: isUnread ? theme.primary : theme.border,
                  },
                  pressed && { opacity: 0.78 },
                ]}
              >
                <View style={[styles.iconCircle, { backgroundColor: theme.surface }]}>
                  <CategoryIcon category={item.category} />
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardTopRow}>
                    <Text
                      style={[
                        styles.categoryTag,
                        { color: theme.primary, backgroundColor: theme.primarySoft },
                      ]}
                    >
                      {item.category}
                    </Text>
                    <Text style={[styles.timestamp, { color: theme.textMuted }]}>
                      {formatRelativeTime(item.timestamp)}
                    </Text>
                  </View>

                  <View style={styles.titleRow}>
                    {isUnread && <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />}
                    <Text
                      style={[styles.cardTitle, { color: theme.text }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                  </View>

                  <Text
                    style={[styles.cardDesc, { color: theme.textMuted }]}
                    numberOfLines={2}
                  >
                    {item.description}
                  </Text>

                  {item.referenceLabel ? (
                    <Text style={[styles.refLabel, { color: theme.primary }]}>
                      Ref: {item.referenceLabel}
                    </Text>
                  ) : null}
                </View>

                {targetRoute ? (
                  <ChevronRight size={18} color={theme.textMuted} />
                ) : null}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  markAllText: {
    ...Typography.captionBold,
    fontSize: 11,
  },
  filterBar: {
    borderBottomWidth: 1,
  },
  filterContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterChipText: {
    ...Typography.captionBold,
  },
  listContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: "center",
    padding: Spacing.xl,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: {
    flex: 1,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  categoryTag: {
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
  },
  timestamp: {
    ...Typography.micro,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  cardTitle: {
    ...Typography.bodyBold,
    flex: 1,
  },
  cardDesc: {
    ...Typography.caption,
    marginTop: 2,
    lineHeight: 17,
  },
  refLabel: {
    ...Typography.micro,
    fontWeight: "600",
    marginTop: 4,
  },
  skeletonWrap: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  skeletonCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  skeletonLine: {
    height: 12,
    borderRadius: 6,
  },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  errorTitle: {
    ...Typography.h3,
    marginBottom: 6,
  },
  errorSub: {
    ...Typography.caption,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  retryText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
});
