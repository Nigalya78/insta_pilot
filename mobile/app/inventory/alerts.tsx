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
import { ArrowLeft, AlertTriangle, ChevronRight } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { LoadingState } from "../../src/components/LoadingState";
import { EmptyState } from "../../src/components/EmptyState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useInventoryAlerts } from "../../src/features/inventory/hooks/use-inventory";
import { InventoryAlertItem } from "../../src/features/inventory/types";

export default function InventoryAlertsScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const { data, isLoading, refetch, isRefetching } = useInventoryAlerts(
    activeWorkspace?.slug,
    "ACTIVE"
  );

  const alerts = data?.alerts || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Low-Stock Alerts</Text>
      </View>

      {isLoading && !isRefetching ? (
        <LoadingState message="Loading stock alerts..." />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No Active Low-Stock Alerts"
          description="All tracked variants are currently above their low-stock thresholds."
        />
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item: InventoryAlertItem) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={Colors.primary[600]}
            />
          }
          renderItem={({ item }) => {
            const productId = item.productId || item.inventory?.productId;
            const productName =
              item.productName || item.inventory?.product?.name || "Product";
            const variantName =
              item.variantName || item.inventory?.variant?.variantName;
            const sku = item.sku || item.inventory?.variant?.sku || "—";
            const isOut = item.alertType === "OUT_OF_STOCK" || item.currentQuantity <= 0;

            return (
              <Pressable
                onPress={() => {
                  if (productId) {
                    router.push(`/product/${productId}` as any);
                  }
                }}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.iconBox}>
                  <AlertTriangle
                    size={20}
                    color={isOut ? Colors.rose[600] : Colors.amber[600]}
                  />
                </View>

                <View style={styles.info}>
                  <Text style={styles.name}>
                    {productName}
                    {variantName ? ` · ${variantName}` : ""}
                  </Text>
                  <Text style={styles.sku}>SKU: {sku}</Text>
                  <Text style={styles.stockLine}>
                    Available: {item.currentQuantity} (Threshold: {item.thresholdQuantity})
                  </Text>
                </View>

                <ChevronRight size={18} color={Colors.slate[400]} />
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { padding: Spacing.xs, marginRight: Spacing.sm },
  headerTitle: { ...Typography.h3, color: Colors.slate[900] },
  listContent: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  pressed: { backgroundColor: Colors.slate[50] },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.amber[50],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  info: { flex: 1 },
  name: { ...Typography.bodyBold, color: Colors.slate[900] },
  sku: { ...Typography.micro, color: Colors.slate[400], marginTop: 2 },
  stockLine: {
    ...Typography.captionBold,
    color: Colors.rose[600],
    marginTop: 4,
  },
});
