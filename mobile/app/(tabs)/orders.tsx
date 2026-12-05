import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Plus, AlertCircle, RefreshCw } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { SearchBar } from "../../src/components/SearchBar";
import { EmptyState } from "../../src/components/EmptyState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useDebounce } from "../../src/hooks/use-debounce";
import { canWriteOrdersAndCustomers } from "../../src/utils/rbac";
import { useInfiniteOrders } from "../../src/features/orders/hooks/use-orders";
import { OrderCard } from "../../src/features/orders/components/OrderCard";
import { OrderSkeleton } from "../../src/features/orders/components/OrderSkeleton";
import {
  OrderListItem,
  OrderStatus,
  PaymentStatus,
} from "../../src/features/orders/types";

const ORDER_STATUS_FILTERS: Array<{ id: OrderStatus | "ALL"; label: string }> = [
  { id: "ALL", label: "All Orders" },
  { id: "DRAFT", label: "Draft" },
  { id: "PENDING_APPROVAL", label: "Pending" },
  { id: "APPROVED", label: "Approved" },
  { id: "PROCESSING", label: "Processing" },
  { id: "READY_TO_SHIP", label: "Ready to Ship" },
  { id: "SHIPPED", label: "Shipped" },
  { id: "DELIVERED", label: "Delivered" },
  { id: "CANCELLED", label: "Cancelled" },
];

const PAYMENT_STATUS_FILTERS: Array<{ id: PaymentStatus | "ALL"; label: string }> = [
  { id: "ALL", label: "All Pay" },
  { id: "UNPAID", label: "Unpaid" },
  { id: "PARTIALLY_PAID", label: "Partial" },
  { id: "PAID", label: "Paid" },
  { id: "REFUNDED", label: "Refunded" },
];

export default function OrdersScreen() {
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | "ALL">("ALL");
  const [selectedPayment, setSelectedPayment] = useState<PaymentStatus | "ALL">("ALL");
  const debouncedSearch = useDebounce(search, 300);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canCreate = canWriteOrdersAndCustomers(activeWorkspace?.role);

  const {
    orders,
    totalCount,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteOrders(activeWorkspace?.slug, {
    search: debouncedSearch,
    status: selectedStatus,
    paymentStatus: selectedPayment,
  });

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: OrderListItem }) => (
      <OrderCard
        order={item}
        onPress={() => router.push(`/order/${item.id}` as any)}
      />
    ),
    []
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        title={`Orders (${totalCount})`}
        showWorkspaceBadge
        rightAction={
          canCreate ? (
            <Pressable
              onPress={() => router.push("/order/create" as any)}
              style={styles.addBtn}
            >
              <Plus size={16} color="#ffffff" />
              <Text style={styles.addBtnText}>New</Text>
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.headerFilters}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search order #, customer name or phone..."
        />

        {/* Order Status Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusTabs}
        >
          {ORDER_STATUS_FILTERS.map((f) => {
            const isActive = selectedStatus === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setSelectedStatus(f.id)}
                style={[styles.statusTab, isActive && styles.statusTabActive]}
              >
                <Text
                  style={[
                    styles.statusTabText,
                    isActive && styles.statusTabTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Payment Status Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.payTabs}
        >
          {PAYMENT_STATUS_FILTERS.map((pf) => {
            const isActive = selectedPayment === pf.id;
            return (
              <Pressable
                key={pf.id}
                onPress={() => setSelectedPayment(pf.id)}
                style={[styles.payTab, isActive && styles.payTabActive]}
              >
                <Text
                  style={[
                    styles.payTabText,
                    isActive && styles.payTabTextActive,
                  ]}
                >
                  {pf.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && orders.length === 0 ? (
        <OrderSkeleton count={6} />
      ) : isError && orders.length === 0 ? (
        <View style={styles.errorContainer}>
          <AlertCircle size={36} color={Colors.rose[500]} />
          <Text style={styles.errorTitle}>Failed to load orders</Text>
          <Text style={styles.errorSubtitle}>
            {error instanceof Error ? error.message : "Please try again."}
          </Text>
          <Pressable onPress={() => refetch()} style={styles.retryBtn}>
            <RefreshCw size={15} color="#ffffff" />
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No Orders Found"
          description={
            search || selectedStatus !== "ALL" || selectedPayment !== "ALL"
              ? "No orders match your current filters."
              : "Confirmed Instagram DM orders and manual orders will appear here."
          }
        />
      ) : (
        <FlatList
          data={orders}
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
                <Text style={styles.footerLoaderText}>Loading more orders...</Text>
              </View>
            ) : undefined
          }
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
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  addBtnText: {
    ...Typography.captionBold,
    color: "#ffffff",
  },
  headerFilters: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statusTabs: {
    flexDirection: "row",
    gap: Spacing.xs + 2,
    paddingTop: Spacing.sm,
  },
  statusTab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  statusTabActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  statusTabText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  statusTabTextActive: {
    color: Colors.primary[700],
  },
  payTabs: {
    flexDirection: "row",
    gap: Spacing.xs,
    paddingTop: Spacing.xs + 2,
  },
  payTab: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[50],
    borderWidth: 1,
    borderColor: Colors.border,
  },
  payTabActive: {
    backgroundColor: Colors.emerald[50],
    borderColor: Colors.emerald[300],
  },
  payTabText: {
    ...Typography.micro,
    fontWeight: "600",
    color: Colors.slate[500],
  },
  payTabTextActive: {
    color: Colors.emerald[700],
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  errorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
  },
  errorTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginTop: Spacing.md,
  },
  errorSubtitle: {
    ...Typography.body,
    color: Colors.slate[500],
    textAlign: "center",
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  retryBtnText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
  footerLoader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  footerLoaderText: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
});
