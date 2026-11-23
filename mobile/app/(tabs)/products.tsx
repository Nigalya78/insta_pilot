import React, { useState } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  ScrollView,
  Pressable,
  Text,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { SearchBar } from "../../src/components/SearchBar";
import { ProductCard } from "../../src/components/ProductCard";
import { EmptyState } from "../../src/components/EmptyState";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { productsApi } from "../../src/services/api/products";

const STOCK_FILTERS = [
  { id: "ALL", label: "All Items" },
  { id: "IN_STOCK", label: "In Stock" },
  { id: "LOW_STOCK", label: "Low Stock" },
  { id: "OUT_OF_STOCK", label: "Out of Stock" },
];

export default function ProductsScreen() {
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("ALL");

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["mobile_products", activeWorkspace?.slug, search],
    queryFn: () =>
      productsApi.list(activeWorkspace!.slug, {
        search: search.trim() || undefined,
      }),
    enabled: !!activeWorkspace?.slug,
  });

  const allProducts = data?.products || [];

  const filteredProducts = allProducts.filter((p) => {
    if (stockFilter === "IN_STOCK") return p.availableStock > 5;
    if (stockFilter === "LOW_STOCK") return p.availableStock > 0 && p.availableStock <= 5;
    if (stockFilter === "OUT_OF_STOCK") return p.availableStock <= 0;
    return true;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader title="Product Catalogue" showWorkspaceBadge />

      <View style={styles.headerFilters}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search product name or SKU..."
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabs}
        >
          {STOCK_FILTERS.map((f) => {
            const isActive = stockFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setStockFilter(f.id)}
                style={[styles.filterTab, isActive && styles.filterTabActive]}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    isActive && styles.filterTabTextActive,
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
        <LoadingState message="Loading product catalogue..." />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          emoji="📦"
          title="No Products Found"
          description={
            search
              ? "No product matching your search criteria."
              : "Your catalogue has no products yet. Add products via web dashboard."
          }
        />
      ) : (
        <FlatList
          data={filteredProducts}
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
            <ProductCard
              product={item}
              onPress={() => router.push(`/product/${item.id}` as any)}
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
  filterTabs: {
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  filterTab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  filterTabActive: {
    backgroundColor: Colors.primary[600],
  },
  filterTabText: {
    ...Typography.micro,
    color: Colors.slate[600],
    fontWeight: "600",
  },
  filterTabTextActive: {
    color: "#ffffff",
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
});

