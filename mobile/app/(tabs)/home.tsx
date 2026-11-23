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
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { StatCard } from "../../src/components/StatCard";
import { LoadingState } from "../../src/components/LoadingState";
import { StatusBadge } from "../../src/components/StatusBadge";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { dashboardApi } from "../../src/services/api/dashboard";

export default function HomeScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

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

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        title={data?.workspace.name || "Dashboard"}
        showWorkspaceBadge
        rightAction={
          <Pressable
            onPress={() => router.push("/(onboarding)/select-workspace")}
            style={styles.switchButton}
          >
            <Text style={styles.switchText}>Switch</Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor={Colors.primary[600]}
          />
        }
      >
        {/* Instagram Connection Status Banner */}
        <View style={styles.igBanner}>
          <View style={styles.igBannerLeft}>
            <Text style={styles.igEmoji}>📸</Text>
            <View>
              <Text style={styles.igTitle}>
                {igAccount ? `@${igAccount.username}` : "Instagram Not Connected"}
              </Text>
              <Text style={styles.igSubtitle}>
                {igAccount ? "DMs & Webhooks Active" : "Connect your IG professional account on web"}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.igPill,
              { backgroundColor: igAccount ? Colors.emerald[50] : Colors.amber[50] },
            ]}
          >
            <Text
              style={[
                styles.igPillText,
                { color: igAccount ? Colors.emerald[700] : Colors.amber[600] },
              ]}
            >
              {igAccount ? "LIVE" : "ACTION REQUIRED"}
            </Text>
          </View>
        </View>

        {/* Primary Metrics Grid */}
        <Text style={styles.sectionTitle}>Overview & Performance</Text>
        <View style={styles.grid}>
          <StatCard
            label="Gross Revenue"
            value={`₹${parseFloat(metrics?.totalRevenue || "0").toLocaleString("en-IN")}`}
            caption="Paid & active orders"
            accentColor={Colors.emerald[600]}
            icon={<DollarSign size={16} color={Colors.emerald[600]} />}
          />
          <StatCard
            label="Pending Fulfillment"
            value={metrics?.pendingOrders || 0}
            caption="Needs packing / ship"
            accentColor={Colors.amber[600]}
            icon={<Clock size={16} color={Colors.amber[600]} />}
          />
        </View>

        <View style={styles.grid}>
          <StatCard
            label="Unread Inquiries"
            value={metrics?.unreadConversations || 0}
            caption="Customer DMs waiting"
            accentColor={Colors.primary[600]}
            icon={<MessageSquare size={16} color={Colors.primary[600]} />}
          />
          <StatCard
            label="Low Stock Alerts"
            value={metrics?.lowStockAlerts || 0}
            caption="SKUs below threshold"
            accentColor={metrics?.lowStockAlerts ? Colors.rose[600] : Colors.slate[500]}
            icon={<AlertTriangle size={16} color={Colors.rose[600]} />}
          />
        </View>

        {/* AI Commerce Engine Activity */}
        <View style={styles.aiCard}>
          <View style={styles.aiCardHeader}>
            <View style={styles.aiCardTitleRow}>
              <Bot size={20} color={Colors.primary[600]} />
              <Text style={styles.aiCardTitle}>Multilingual AI Engine</Text>
            </View>
            <Text style={styles.aiCount}>{metrics?.aiAutomationsCount || 0} actions</Text>
          </View>
          <Text style={styles.aiCardText}>
            Universal Indian Language support active (all 22 Constitution Scheduled languages + English).
            Customer enquiries are automatically detected and addressed.
          </Text>
        </View>

        {/* Recent Orders Section */}
        <View style={styles.ordersHeaderRow}>
          <Text style={styles.sectionTitle}>Recent Orders</Text>
          <Pressable
            onPress={() => router.push("/(tabs)/orders")}
            style={styles.viewAllRow}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <ArrowRight size={14} color={Colors.primary[600]} />
          </Pressable>
        </View>

        {recentOrders.length === 0 ? (
          <View style={styles.emptyOrdersCard}>
            <ShoppingBag size={24} color={Colors.slate[400]} />
            <Text style={styles.emptyOrdersText}>No orders recorded yet</Text>
          </View>
        ) : (
          <View style={styles.ordersList}>
            {recentOrders.map((ord) => (
              <Pressable
                key={ord.id}
                onPress={() => router.push(`/order/${ord.id}` as any)}
                style={({ pressed }) => [styles.orderItem, pressed && styles.orderItemPressed]}
              >
                <View style={styles.orderLeft}>
                  <Text style={styles.orderNumber}>{ord.orderNumber}</Text>
                  <Text style={styles.orderCustomer}>{ord.customerName}</Text>
                  <Text style={styles.orderItemsPreview} numberOfLines={1}>
                    {ord.itemsPreview}
                  </Text>
                </View>

                <View style={styles.orderRight}>
                  <Text style={styles.orderAmount}>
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
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  switchButton: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
  },
  switchText: {
    ...Typography.captionBold,
    color: Colors.slate[700],
  },
  igBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  igBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  igEmoji: {
    fontSize: 24,
    marginRight: Spacing.sm,
  },
  igTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  igSubtitle: {
    ...Typography.caption,
    color: Colors.slate[500],
    fontSize: 11,
  },
  igPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  igPillText: {
    ...Typography.micro,
    fontWeight: "700",
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginBottom: Spacing.sm,
  },
  grid: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  aiCard: {
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary[100],
    marginBottom: Spacing.xl,
  },
  aiCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  aiCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  aiCardTitle: {
    ...Typography.bodyBold,
    color: Colors.primary[900],
  },
  aiCount: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.primary[700],
    backgroundColor: "#ffffff",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  aiCardText: {
    ...Typography.caption,
    color: Colors.primary[900],
    lineHeight: 16,
  },
  ordersHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  viewAllRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: {
    ...Typography.captionBold,
    color: Colors.primary[600],
  },
  emptyOrdersCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyOrdersText: {
    ...Typography.caption,
    color: Colors.slate[400],
    marginTop: Spacing.xs,
  },
  ordersList: {
    gap: Spacing.sm,
  },
  orderItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  orderItemPressed: {
    backgroundColor: Colors.slate[50],
  },
  orderLeft: {
    flex: 1,
    marginRight: Spacing.md,
  },
  orderNumber: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  orderCustomer: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
  orderItemsPreview: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
  orderRight: {
    alignItems: "flex-end",
    gap: Spacing.xs,
  },
  orderAmount: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
});

