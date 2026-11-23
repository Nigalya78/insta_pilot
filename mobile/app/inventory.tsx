import React from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, AlertTriangle, CheckCircle, Package } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { LoadingState } from "../src/components/LoadingState";
import { EmptyState } from "../src/components/EmptyState";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { inventoryApi } from "../src/services/api/inventory";

export default function InventoryScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const {
    data: invData,
    isLoading: isLoadingInv,
    refetch: refetchInv,
    isRefetching: isRefetchingInv,
  } = useQuery({
    queryKey: ["mobile_inventory", activeWorkspace?.slug],
    queryFn: () => inventoryApi.list(activeWorkspace!.slug),
    enabled: !!activeWorkspace?.slug,
  });

  const { data: alertsData, refetch: refetchAlerts } = useQuery({
    queryKey: ["mobile_inventory_alerts", activeWorkspace?.slug],
    queryFn: () => inventoryApi.getAlerts(activeWorkspace!.slug),
    enabled: !!activeWorkspace?.slug,
  });

  const inventoryItems = invData?.inventory || [];
  const alerts = alertsData?.alerts || [];

  const handleRefresh = async () => {
    await Promise.all([refetchInv(), refetchAlerts()]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Inventory & Stock Levels</Text>
      </View>

      {/* Alerts Notice */}
      {alerts.length > 0 && (
        <View style={styles.alertBanner}>
          <AlertTriangle size={18} color={Colors.rose[700]} />
          <Text style={styles.alertBannerText}>
            {alerts.length} item{alerts.length > 1 ? "s" : ""} require replenishment!
          </Text>
        </View>
      )}

      {isLoadingInv && !isRefetchingInv ? (
        <LoadingState message="Loading inventory data..." />
      ) : inventoryItems.length === 0 ? (
        <EmptyState
          emoji="📦"
          title="No Inventory Tracked"
          description="Your catalogue does not have any tracked inventory items yet."
        />
      ) : (
        <FlatList
          data={inventoryItems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingInv}
              onRefresh={handleRefresh}
              tintColor={Colors.primary[600]}
            />
          }
          renderItem={({ item }) => {
            const available = item.availableQuantity ?? item.availableStock ?? 0;
            const isLow = available <= 5 && available > 0;
            const isOut = available <= 0;

            return (
              <View style={styles.itemCard}>
                <View style={styles.cardTop}>
                  <View style={styles.skuBadge}>
                    <Text style={styles.skuText}>{item.sku}</Text>
                  </View>
                  <View
                    style={[
                      styles.stockPill,
                      isOut
                        ? styles.stockOut
                        : isLow
                        ? styles.stockLow
                        : styles.stockNormal,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stockPillText,
                        isOut
                          ? styles.stockOutText
                          : isLow
                          ? styles.stockLowText
                          : styles.stockNormalText,
                      ]}
                    >
                      {isOut ? "Out of Stock" : isLow ? "Low Stock" : "In Stock"}
                    </Text>
                  </View>
                </View>

                {/* Numbers Grid */}
                <View style={styles.numbersRow}>
                  <View style={styles.numBox}>
                    <Text style={styles.numLabel}>ON HAND</Text>
                    <Text style={styles.numValue}>
                      {item.onHandQuantity ?? item.physicalStock}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.numBox}>
                    <Text style={styles.numLabel}>RESERVED</Text>
                    <Text style={styles.numValue}>
                      {item.reservedQuantity ?? item.reservedStock}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.numBox}>
                    <Text style={styles.numLabel}>AVAILABLE</Text>
                    <Text
                      style={[
                        styles.numValue,
                        isOut ? styles.textRose : isLow ? styles.textAmber : styles.textEmerald,
                      ]}
                    >
                      {available}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    padding: Spacing.xs,
    marginRight: Spacing.xs,
  },
  headerTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  alertBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.rose[50],
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.rose[200],
  },
  alertBannerText: {
    ...Typography.micro,
    color: Colors.rose[800],
    fontWeight: "700",
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  itemCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  skuBadge: {
    backgroundColor: Colors.slate[100],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  skuText: {
    ...Typography.micro,
    color: Colors.slate[800],
    fontWeight: "700",
  },
  stockPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  stockNormal: {
    backgroundColor: Colors.emerald[50],
  },
  stockNormalText: {
    color: Colors.emerald[700],
  },
  stockLow: {
    backgroundColor: Colors.amber[50],
  },
  stockLowText: {
    color: Colors.amber[700],
  },
  stockOut: {
    backgroundColor: Colors.rose[50],
  },
  stockOutText: {
    color: Colors.rose[700],
  },
  stockPillText: {
    ...Typography.micro,
    fontWeight: "700",
  },
  numbersRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.slate[50],
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
  },
  numBox: {
    flex: 1,
    alignItems: "center",
  },
  numLabel: {
    ...Typography.micro,
    fontSize: 10,
    color: Colors.slate[400],
    fontWeight: "700",
  },
  numValue: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.border,
  },
  textRose: {
    color: Colors.rose[600],
  },
  textAmber: {
    color: Colors.amber[600],
  },
  textEmerald: {
    color: Colors.emerald[600],
  },
});

