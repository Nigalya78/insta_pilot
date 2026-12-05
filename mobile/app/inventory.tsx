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
import {
  ArrowLeft,
  AlertTriangle,
  History,
  Bell,
  SlidersHorizontal,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { SearchBar } from "../src/components/SearchBar";
import { LoadingState } from "../src/components/LoadingState";
import { EmptyState } from "../src/components/EmptyState";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { useDebounce } from "../src/hooks/use-debounce";
import { canAdjustInventory } from "../src/utils/rbac";
import {
  useInventorySummary,
  useInfiniteInventory,
} from "../src/features/inventory/hooks/use-inventory";
import { InventoryListItem } from "../src/features/inventory/types";
import { StockAdjustmentModal } from "../src/features/inventory/components/StockAdjustmentModal";

type InventoryFilter =
  | "ALL"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "TRACK_QUANTITY"
  | "MADE_TO_ORDER"
  | "NOT_TRACKED";

const INVENTORY_FILTERS: Array<{ id: InventoryFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "LOW_STOCK", label: "Low Stock" },
  { id: "OUT_OF_STOCK", label: "Out of Stock" },
  { id: "TRACK_QUANTITY", label: "Tracked" },
  { id: "MADE_TO_ORDER", label: "Made to Order" },
  { id: "NOT_TRACKED", label: "Untracked" },
];

export default function InventoryScreen() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<InventoryFilter>("ALL");
  const [adjustItem, setAdjustItem] = useState<InventoryListItem | null>(null);
  const debouncedSearch = useDebounce(search, 300);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canAdjust = canAdjustInventory(activeWorkspace?.role);

  const { data: summary, refetch: refetchSummary } = useInventorySummary(
    activeWorkspace?.slug
  );

  const queryParams = {
    search: debouncedSearch.trim() || undefined,
    lowStock: activeFilter === "LOW_STOCK" ? true : undefined,
    outOfStock: activeFilter === "OUT_OF_STOCK" ? true : undefined,
    trackingMode:
      activeFilter === "TRACK_QUANTITY" ||
      activeFilter === "MADE_TO_ORDER" ||
      activeFilter === "NOT_TRACKED"
        ? activeFilter
        : undefined,
  };

  const {
    items,
    isLoading,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteInventory(activeWorkspace?.slug, queryParams);

  const handleRefresh = async () => {
    await Promise.all([refetch(), refetchSummary()]);
  };

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: InventoryListItem }) => {
      const isTracked = item.trackingMode === "TRACK_QUANTITY";
      const isMto = item.trackingMode === "MADE_TO_ORDER";
      const isOut = isTracked && item.availableQuantity <= 0;
      const isLow = isTracked && !isOut && item.isLowStock;

      return (
        <View style={styles.itemCard}>
          <View style={styles.cardTop}>
            <View style={styles.skuBadge}>
              <Text style={styles.skuText}>{item.sku}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                isMto
                  ? styles.pillIndigo
                  : !isTracked
                  ? styles.pillSlate
                  : isOut
                  ? styles.pillRose
                  : isLow
                  ? styles.pillAmber
                  : styles.pillEmerald,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  isMto
                    ? styles.textIndigo
                    : !isTracked
                    ? styles.textSlate
                    : isOut
                    ? styles.textRose
                    : isLow
                    ? styles.textAmber
                    : styles.textEmerald,
                ]}
              >
                {isMto
                  ? "Made to Order"
                  : !isTracked
                  ? "Untracked"
                  : isOut
                  ? "Out of Stock"
                  : isLow
                  ? "Low Stock"
                  : "In Stock"}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => router.push(`/product/${item.productId}` as any)}
          >
            <Text style={styles.productName}>{item.productName}</Text>
            {item.variantName ? (
              <Text style={styles.variantName}>{item.variantName}</Text>
            ) : null}
          </Pressable>

          {isTracked ? (
            <View style={styles.metricsRow}>
              <View style={styles.metricCol}>
                <Text style={styles.metricLabel}>Physical</Text>
                <Text style={styles.metricValue}>{item.physicalQuantity}</Text>
              </View>
              <View style={styles.metricCol}>
                <Text style={styles.metricLabel}>Reserved</Text>
                <Text style={styles.metricValue}>{item.reservedQuantity}</Text>
              </View>
              <View style={styles.metricCol}>
                <Text style={styles.metricLabel}>Available</Text>
                <Text style={[styles.metricValue, { color: Colors.primary[700] }]}>
                  {item.availableQuantity}
                </Text>
              </View>
              {canAdjust && (
                <Pressable
                  onPress={() => setAdjustItem(item)}
                  style={styles.adjustBtn}
                >
                  <SlidersHorizontal size={13} color={Colors.primary[700]} />
                  <Text style={styles.adjustBtnText}>Adjust</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Text style={styles.modeNote}>
              {isMto
                ? "Produced on order — stock quantity not deducted."
                : "Inventory quantity tracking is disabled for this variant."}
            </Text>
          )}
        </View>
      );
    },
    [canAdjust]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Inventory Management</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push("/inventory/alerts" as any)}
            style={styles.headerIconBtn}
            accessibilityLabel="Low-stock alerts"
          >
            <Bell size={18} color={Colors.amber[600]} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/inventory/movements" as any)}
            style={styles.headerIconBtn}
            accessibilityLabel="Movement history ledger"
          >
            <History size={18} color={Colors.primary[600]} />
          </Pressable>
        </View>
      </View>

      {/* Summary Strip */}
      {summary && (
        <View style={styles.summaryStrip}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryVal}>{summary.totalTrackedItems}</Text>
            <Text style={styles.summaryLabel}>Variants</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={[styles.summaryVal, { color: Colors.emerald[700] }]}>
              {summary.totalAvailableStock}
            </Text>
            <Text style={styles.summaryLabel}>Available</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={[styles.summaryVal, { color: Colors.amber[600] }]}>
              {summary.lowStockCount}
            </Text>
            <Text style={styles.summaryLabel}>Low Stock</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={[styles.summaryVal, { color: Colors.rose[600] }]}>
              {summary.outOfStockCount}
            </Text>
            <Text style={styles.summaryLabel}>Out</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={[styles.summaryVal, { color: Colors.indigo[600] }]}>
              {summary.byTrackingMode.MADE_TO_ORDER}
            </Text>
            <Text style={styles.summaryLabel}>MTO</Text>
          </View>
        </View>
      )}

      {/* Search & Filters */}
      <View style={styles.filterSection}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search product or SKU..."
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabs}
        >
          {INVENTORY_FILTERS.map((f) => {
            const active = activeFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setActiveFilter(f.id)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && items.length === 0 ? (
        <LoadingState message="Loading inventory levels..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No Inventory Items Found"
          description="No variants match your current inventory filter."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={true}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                handleRefresh();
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

      {activeWorkspace?.slug && (
        <StockAdjustmentModal
          visible={!!adjustItem}
          onClose={() => setAdjustItem(null)}
          workspaceSlug={activeWorkspace.slug}
          item={adjustItem}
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
    marginRight: Spacing.sm,
  },
  headerTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    flex: 1,
  },
  headerActions: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  headerIconBtn: {
    padding: Spacing.xs + 2,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
  },
  summaryStrip: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.sm,
  },
  summaryBox: {
    flex: 1,
    alignItems: "center",
  },
  summaryVal: {
    ...Typography.h3,
    color: Colors.slate[900],
  },
  summaryLabel: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 1,
  },
  filterSection: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterTabs: {
    flexDirection: "row",
    gap: Spacing.xs + 2,
    paddingTop: Spacing.sm,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  filterPillActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  filterPillText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  filterPillTextActive: {
    color: Colors.primary[700],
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
    marginBottom: Spacing.xs,
  },
  skuBadge: {
    backgroundColor: Colors.slate[100],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  skuText: {
    ...Typography.micro,
    color: Colors.slate[700],
    fontWeight: "700",
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  statusPillText: {
    ...Typography.micro,
    fontWeight: "700",
  },
  pillEmerald: { backgroundColor: Colors.emerald[50] },
  textEmerald: { color: Colors.emerald[700] },
  pillAmber: { backgroundColor: Colors.amber[50] },
  textAmber: { color: Colors.amber[700] },
  pillRose: { backgroundColor: Colors.rose[50] },
  textRose: { color: Colors.rose[600] },
  pillIndigo: { backgroundColor: Colors.indigo[50] },
  textIndigo: { color: Colors.indigo[700] },
  pillSlate: { backgroundColor: Colors.slate[100] },
  textSlate: { color: Colors.slate[600] },
  productName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  variantName: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  metricCol: {
    flex: 1,
  },
  metricLabel: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  metricValue: {
    ...Typography.bodyBold,
    color: Colors.slate[800],
    marginTop: 1,
  },
  adjustBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  adjustBtnText: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  modeNote: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: Spacing.xs + 2,
    fontStyle: "italic",
  },
  footerLoader: {
    paddingVertical: Spacing.md,
    alignItems: "center",
  },
});
