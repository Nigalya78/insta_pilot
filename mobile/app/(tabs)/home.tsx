import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  DollarSign,
  ShoppingBag,
  MessageSquare,
  AlertTriangle,
  Bot,
  Clock,
  ArrowRight,
  Bell,
  PlusCircle,
  Boxes,
  BarChart3,
  Instagram,
  CreditCard,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { StatCard } from "../../src/components/StatCard";
import { LoadingState } from "../../src/components/LoadingState";
import { StatusBadge } from "../../src/components/StatusBadge";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { dashboardApi } from "../../src/services/api/dashboard";
import { useNotificationUnreadCount } from "../../src/features/notifications/hooks/use-notifications";
import {
  canManageCatalogue,
  canWriteOrdersAndCustomers,
} from "../../src/utils/rbac";
import { useT } from "../../src/i18n/translations";

export default function HomeScreen() {
  const theme = useThemeColors();
  const t = useT();
  const user = useAuthStore((s) => s.user);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const { unreadCount: notifCount, refetch: refetchNotifs } =
    useNotificationUnreadCount();

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["dashboard_summary", activeWorkspace?.slug],
    queryFn: () => dashboardApi.getSummary(activeWorkspace!.slug),
    enabled: !!activeWorkspace?.slug,
  });

  if (isLoading && !isRefetching) {
    return <LoadingState message="Loading store dashboard..." />;
  }

  const metrics = data?.metrics;
  const igAccount = data?.instagramAccount;
  const recentOrders = data?.recentOrders || [];
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const canCreateOrder = canWriteOrdersAndCustomers(activeWorkspace?.role);
  const canCreateProduct = canManageCatalogue(activeWorkspace?.role);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {/* Custom Operations Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: theme.card, borderBottomColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => router.push("/(onboarding)/select-workspace" as any)}
          style={{ flex: 1 }}
        >
          <Text style={[styles.headerDate, { color: theme.textMuted }]}>
            {todayLabel}
          </Text>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            {data?.workspace.name || activeWorkspace?.name || "Dashboard"}
          </Text>
        </Pressable>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push("/notifications" as any)}
            style={[styles.iconBtn, { backgroundColor: theme.surface }]}
            accessibilityLabel="Open Notifications"
            accessibilityRole="button"
          >
            <Bell size={19} color={theme.text} />
            {notifCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>
                  {notifCount > 9 ? "9+" : notifCount}
                </Text>
              </View>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push("/settings/profile" as any)}
            style={[styles.avatarBtn, { backgroundColor: theme.primarySoft }]}
            accessibilityLabel="Open Profile"
            accessibilityRole="button"
          >
            <Text style={[styles.avatarText, { color: theme.primary }]}>
              {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
              refetchNotifs();
            }}
            tintColor={theme.primary}
          />
        }
      >
        {/* Instagram Connection Status Banner */}
        <Pressable
          onPress={() => router.push("/settings/connected-accounts" as any)}
          style={[
            styles.igBanner,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.igBannerLeft}>
            <View style={{ marginRight: Spacing.sm }}>
              <Instagram size={22} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.igTitle, { color: theme.text }]}>
                {igAccount ? `@${igAccount.username}` : "Instagram Not Connected"}
              </Text>
              <Text style={[styles.igSubtitle, { color: theme.textMuted }]}>
                {igAccount
                  ? "DMs & Webhooks Active"
                  : "Tap to check Connected Accounts"}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.igPill,
              {
                backgroundColor: igAccount ? Colors.emerald[50] : Colors.amber[50],
              },
            ]}
          >
            <Text
              style={[
                styles.igPillText,
                { color: igAccount ? Colors.emerald[700] : Colors.amber[600] },
              ]}
            >
              {igAccount ? "LIVE" : "SETUP"}
            </Text>
          </View>
        </Pressable>

        {/* Primary Metrics Grid */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t("dashboard.overview")}
          </Text>
          <Pressable
            onPress={() => router.push("/analytics" as any)}
            style={styles.viewAllRow}
          >
            <BarChart3 size={14} color={theme.primary} />
            <Text style={[styles.viewAllText, { color: theme.primary }]}>
              {t("dashboard.viewAnalytics")}
            </Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          <Pressable style={styles.gridItem} onPress={() => router.push("/analytics" as any)}>
            <StatCard
              label="Gross Revenue"
              value={`₹${parseFloat(metrics?.totalRevenue || "0").toLocaleString("en-IN")}`}
              caption="Paid & active orders"
              accentColor={Colors.emerald[600]}
              icon={<DollarSign size={16} color={Colors.emerald[600]} />}
            />
          </Pressable>
          <Pressable style={styles.gridItem} onPress={() => router.push("/(tabs)/orders")}>
            <StatCard
              label="Pending Fulfillment"
              value={metrics?.pendingOrders || 0}
              caption="Needs packing / ship"
              accentColor={Colors.amber[600]}
              icon={<Clock size={16} color={Colors.amber[600]} />}
            />
          </Pressable>
        </View>

        <View style={styles.grid}>
          <Pressable style={styles.gridItem} onPress={() => router.push("/(tabs)/inbox")}>
            <StatCard
              label="Unread Inquiries"
              value={metrics?.unreadConversations || 0}
              caption="Customer DMs waiting"
              accentColor={Colors.primary[600]}
              icon={<MessageSquare size={16} color={Colors.primary[600]} />}
            />
          </Pressable>
          <Pressable
            style={styles.gridItem}
            onPress={() => router.push("/inventory/alerts" as any)}
          >
            <StatCard
              label="Low Stock Alerts"
              value={metrics?.lowStockAlerts || 0}
              caption="SKUs below threshold"
              accentColor={metrics?.lowStockAlerts ? Colors.rose[600] : Colors.slate[500]}
              icon={<AlertTriangle size={16} color={Colors.rose[600]} />}
            />
          </Pressable>
        </View>

        {/* RBAC-Gated Quick Actions */}
        <Text style={[styles.sectionTitle, { color: theme.text, marginTop: Spacing.sm }]}>
          {t("dashboard.quickActions")}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionsRow}
        >
          <Pressable
            onPress={() => router.push("/(tabs)/inbox")}
            style={[
              styles.actionChip,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <MessageSquare size={16} color={theme.primary} />
            <Text style={[styles.actionChipText, { color: theme.text }]}>
              {t("dashboard.openInbox")}
            </Text>
          </Pressable>

          {canCreateOrder && (
            <Pressable
              onPress={() => router.push("/order/create" as any)}
              style={[
                styles.actionChip,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <PlusCircle size={16} color={Colors.emerald[600]} />
              <Text style={[styles.actionChipText, { color: theme.text }]}>
                {t("dashboard.createOrder")}
              </Text>
            </Pressable>
          )}

          {canCreateProduct && (
            <Pressable
              onPress={() => router.push("/product/create" as any)}
              style={[
                styles.actionChip,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <PlusCircle size={16} color={Colors.indigo[600]} />
              <Text style={[styles.actionChipText, { color: theme.text }]}>
                {t("dashboard.addProduct")}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => router.push("/inventory" as any)}
            style={[
              styles.actionChip,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Boxes size={16} color={Colors.amber[600]} />
            <Text style={[styles.actionChipText, { color: theme.text }]}>
              {t("dashboard.viewInventory")}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push("/settings/billing" as any)}
            style={[
              styles.actionChip,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <CreditCard size={16} color={theme.primary} />
            <Text style={[styles.actionChipText, { color: theme.text }]}>
              Subscription Plans
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push("/settings/connected-accounts" as any)}
            style={[
              styles.actionChip,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Instagram size={16} color={Colors.rose[600]} />
            <Text style={[styles.actionChipText, { color: theme.text }]}>
              Instagram API
            </Text>
          </Pressable>
        </ScrollView>

        {/* AI Commerce Engine Activity */}
        <View
          style={[
            styles.aiCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.aiCardHeader}>
            <View style={styles.aiCardTitleRow}>
              <Bot size={20} color={theme.primary} />
              <Text style={[styles.aiCardTitle, { color: theme.text }]}>
                Multilingual AI Engine
              </Text>
            </View>
            <Text style={[styles.aiCount, { color: theme.primary }]}>
              {metrics?.aiAutomationsCount || 0} actions
            </Text>
          </View>
          <Text style={[styles.aiCardText, { color: theme.textMuted }]}>
            Auto-detects customer enquiries across 22 Indian Scheduled Languages + English.
          </Text>
        </View>

        {/* Recent Orders Section */}
        <View style={styles.ordersHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t("dashboard.recentOrders")}
          </Text>
          <Pressable
            onPress={() => router.push("/(tabs)/orders")}
            style={styles.viewAllRow}
          >
            <Text style={[styles.viewAllText, { color: theme.primary }]}>View All</Text>
            <ArrowRight size={14} color={theme.primary} />
          </Pressable>
        </View>

        {recentOrders.length === 0 ? (
          <View
            style={[
              styles.emptyOrdersCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <ShoppingBag size={24} color={theme.textMuted} />
            <Text style={[styles.emptyOrdersText, { color: theme.textMuted }]}>
              No orders recorded yet
            </Text>
          </View>
        ) : (
          <View style={styles.ordersList}>
            {recentOrders.map((ord) => (
              <Pressable
                key={ord.id}
                onPress={() => router.push(`/order/${ord.id}` as any)}
                style={({ pressed }) => [
                  styles.orderItem,
                  { backgroundColor: theme.card, borderColor: theme.border },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.orderNumber, { color: theme.text }]}>
                    {ord.orderNumber}
                  </Text>
                  <Text style={[styles.orderCustomer, { color: theme.textMuted }]}>
                    {ord.customerName}
                  </Text>
                  <Text
                    style={[styles.orderItemsPreview, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {ord.itemsPreview}
                  </Text>
                </View>

                <View style={styles.orderRight}>
                  <Text style={[styles.orderAmount, { color: theme.text }]}>
                    ₹{parseFloat(ord.totalAmount).toLocaleString("en-IN")}
                  </Text>
                  <StatusBadge status={ord.orderStatus} type="order" />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  headerDate: {
    ...Typography.micro,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  headerTitle: {
    ...Typography.h2,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Colors.rose[600],
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "700",
  },
  avatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    ...Typography.bodyBold,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 28,
  },
  igBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  igBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  igEmoji: { fontSize: 24, marginRight: Spacing.sm },
  igTitle: { ...Typography.bodyBold },
  igSubtitle: { ...Typography.caption, fontSize: 11 },
  igPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  igPillText: { ...Typography.micro, fontWeight: "700" },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.h3,
    marginBottom: Spacing.sm,
  },
  grid: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  gridItem: {
    flex: 1,
  },
  actionsRow: {
    gap: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  actionChipText: {
    ...Typography.captionBold,
  },
  aiCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  aiCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  aiCardTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiCardTitle: { ...Typography.bodyBold },
  aiCount: { ...Typography.captionBold },
  aiCardText: { ...Typography.caption, lineHeight: 18 },
  ordersHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  viewAllRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewAllText: { ...Typography.captionBold },
  emptyOrdersCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    gap: Spacing.sm,
  },
  emptyOrdersText: { ...Typography.caption },
  ordersList: { gap: Spacing.sm },
  orderItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  orderNumber: { ...Typography.bodyBold },
  orderCustomer: { ...Typography.caption, marginTop: 2 },
  orderItemsPreview: { ...Typography.micro, marginTop: 2 },
  orderRight: { alignItems: "flex-end", gap: 4 },
  orderAmount: { ...Typography.bodyBold },
});
