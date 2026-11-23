import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ScrollView,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { SearchBar } from "../../src/components/SearchBar";
import { OrderCard } from "../../src/components/OrderCard";
import { EmptyState } from "../../src/components/EmptyState";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { ordersApi } from "../../src/services/api/orders";

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "PENDING_APPROVAL", label: "Pending" },
  { id: "PROCESSING", label: "Processing" },
  { id: "READY_TO_SHIP", label: "Ready to Ship" },
  { id: "SHIPPED", label: "Shipped" },
  { id: "DELIVERED", label: "Delivered" },
];

export default function OrdersScreen() {
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["mobile_orders", activeWorkspace?.slug, search, selectedStatus],
    queryFn: () =>
      ordersApi.list(activeWorkspace!.slug, {
        search: search.trim() || undefined,
        status: selectedStatus !== "ALL" ? selectedStatus : undefined,
      }),
    enabled: !!activeWorkspace?.slug,
  });

  const orders = data?.orders || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader title="Orders & Checkout" showWorkspaceBadge />

      <View style={styles.headerFilters}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search order number or customer..."
        />

        {/* Status Filter Horizontal Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusTabs}
        >
          {STATUS_FILTERS.map((f) => {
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
      </View>

      {isLoading && !isRefetching ? (
        <LoadingState message="Loading store orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          emoji="🛍️"
          title="No Orders Found"
          description={
            search
              ? "No order matches your current filter or search criteria."
              : "When customers confirm purchases via Instagram DM or manual checkout, they will appear here."
          }
        />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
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
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              onPress={() => router.push(`/order/${item.id}` as any)}
            />
          )}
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
  headerFilters: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statusTabs: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  statusTab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  statusTabActive: {
    backgroundColor: Colors.primary[600],
  },
  statusTabText: {
    ...Typography.micro,
    color: Colors.slate[600],
    fontWeight: "600",
  },
  statusTabTextActive: {
    color: "#ffffff",
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
});

