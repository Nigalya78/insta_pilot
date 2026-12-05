import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { LoadingState } from "../../src/components/LoadingState";
import { EmptyState } from "../../src/components/EmptyState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useInfiniteInventoryMovements } from "../../src/features/inventory/hooks/use-inventory";
import { InventoryMovementItem } from "../../src/features/inventory/types";

const MOVEMENT_FILTERS = [
  { id: "ALL", label: "All Types" },
  { id: "MANUAL_ADD", label: "Added" },
  { id: "MANUAL_REMOVE", label: "Removed" },
  { id: "CORRECTION", label: "Correction" },
  { id: "DAMAGED", label: "Damaged" },
  { id: "RETURN", label: "Return" },
  { id: "RESERVATION_HOLD", label: "Reserved" },
  { id: "RESERVATION_COMMIT", label: "Sold" },
];

export default function InventoryMovementsScreen() {
  const [movementType, setMovementType] = useState("ALL");
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const {
    movements,
    isLoading,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteInventoryMovements(activeWorkspace?.slug, {
    movementType: movementType !== "ALL" ? movementType : undefined,
  });

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(({ item }: { item: InventoryMovementItem }) => {
    const isPositive = item.quantityDelta >= 0;
    const productName = item.inventory?.product?.name || "Product";
    const variantName = item.inventory?.variant?.variantName;
    const sku = item.inventory?.variant?.sku;

    return (
      <View style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.typeText}>{item.movementType.replace(/_/g, " ")}</Text>
          <Text
            style={[
              styles.deltaText,
              { color: isPositive ? Colors.emerald[700] : Colors.rose[600] },
            ]}
          >
            {isPositive ? `+${item.quantityDelta}` : item.quantityDelta}
          </Text>
        </View>

        <Text style={styles.productName}>
          {productName}
          {variantName ? ` · ${variantName}` : ""}
        </Text>
        {sku ? <Text style={styles.skuText}>SKU: {sku}</Text> : null}

        <Text style={styles.qtyTransition}>
          Stock: {item.previousQuantity} → {item.newQuantity}
        </Text>

        {item.reason ? <Text style={styles.reason}>Reason: {item.reason}</Text> : null}

        <View style={styles.footer}>
          <Text style={styles.metaText}>
            {item.performedByName ? `By ${item.performedByName}` : "System"}
          </Text>
          <Text style={styles.metaText}>
            {new Date(item.createdAt).toLocaleString()}
          </Text>
        </View>
      </View>
    );
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Inventory Movement Ledger</Text>
      </View>

      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabs}
        >
          {MOVEMENT_FILTERS.map((f) => {
            const active = movementType === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setMovementType(f.id)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && movements.length === 0 ? (
        <LoadingState message="Loading movement ledger..." />
      ) : movements.length === 0 ? (
        <EmptyState
          title="No Movements Found"
          description="Stock adjustments, reservations, and sales ledger entries will appear here."
        />
      ) : (
        <FlatList
          data={movements}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          initialNumToRender={15}
          maxToRenderPerBatch={12}
          windowSize={7}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={Colors.primary[600]}
            />
          }
          renderItem={renderItem}
          ListFooterComponent={
            isFetchingNextPage ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={Colors.primary[600]} />
              </View>
            ) : undefined
          }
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
  filterBar: {
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.sm,
  },
  filterTabs: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xs + 2,
  },
  pill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  pillActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  pillText: { ...Typography.captionBold, color: Colors.slate[600] },
  pillTextActive: { color: Colors.primary[700] },
  listContent: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  typeText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.primary[700],
    textTransform: "uppercase",
  },
  deltaText: {
    ...Typography.bodyBold,
  },
  productName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  skuText: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 1,
  },
  qtyTransition: {
    ...Typography.captionBold,
    color: Colors.slate[700],
    marginTop: 4,
  },
  reason: {
    ...Typography.caption,
    color: Colors.slate[600],
    marginTop: 3,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  metaText: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  footerLoader: {
    paddingVertical: Spacing.md,
    alignItems: "center",
  },
});
