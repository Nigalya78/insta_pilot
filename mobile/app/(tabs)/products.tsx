import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  ScrollView,
  Pressable,
  Text,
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
import { canManageCatalogue } from "../../src/utils/rbac";
import { useInfiniteProducts } from "../../src/features/products/hooks/use-products";
import { ProductCard } from "../../src/features/products/components/ProductCard";
import { ProductSkeleton } from "../../src/features/products/components/ProductSkeleton";
import { ProductItem, ProductStatus } from "../../src/features/products/types";

const STATUS_FILTERS: Array<{ id: ProductStatus | "ALL"; label: string }> = [
  { id: "ALL", label: "All Status" },
  { id: "ACTIVE", label: "Active" },
  { id: "DRAFT", label: "Draft" },
  { id: "ARCHIVED", label: "Archived" },
];

export default function ProductsScreen() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProductStatus | "ALL">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const debouncedSearch = useDebounce(search, 300);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canEdit = canManageCatalogue(activeWorkspace?.role);

  const {
    products,
    totalCount,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteProducts(activeWorkspace?.slug, {
    search: debouncedSearch,
    status: statusFilter,
    category: categoryFilter,
  });

  // Build category chips dynamically from loaded products
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    if (categoryFilter !== "ALL") set.add(categoryFilter);
    return ["ALL", ...Array.from(set).sort()];
  }, [products, categoryFilter]);

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: ProductItem }) => (
      <ProductCard
        product={item}
        onPress={() => router.push(`/product/${item.id}` as any)}
      />
    ),
    []
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        title={`Products (${totalCount})`}
        showWorkspaceBadge
        rightAction={
          canEdit ? (
            <Pressable
              onPress={() => router.push("/product/create" as any)}
              style={styles.addBtn}
            >
              <Plus size={16} color="#ffffff" />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.headerFilters}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search product name or SKU..."
        />

        {/* Status Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterTabs}
        >
          {STATUS_FILTERS.map((f) => {
            const isActive = statusFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setStatusFilter(f.id)}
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

          {categories.length > 1 && <View style={styles.divider} />}

          {categories.length > 1 &&
            categories.map((cat) => {
              const isActive = categoryFilter === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategoryFilter(cat)}
                  style={[styles.filterTab, isActive && styles.catTabActive]}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      isActive && styles.catTabTextActive,
                    ]}
                  >
                    {cat === "ALL" ? "All Categories" : cat}
                  </Text>
                </Pressable>
              );
            })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && products.length === 0 ? (
        <ProductSkeleton count={6} />
      ) : isError && products.length === 0 ? (
        <View style={styles.errorContainer}>
          <AlertCircle size={36} color={Colors.rose[500]} />
          <Text style={styles.errorTitle}>Failed to load products</Text>
          <Text style={styles.errorSubtitle}>
            {error instanceof Error ? error.message : "Please try again."}
          </Text>
          <Pressable onPress={() => refetch()} style={styles.retryBtn}>
            <RefreshCw size={15} color="#ffffff" />
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : products.length === 0 ? (
        <EmptyState
          title="No Products Found"
          description={
            search || statusFilter !== "ALL" || categoryFilter !== "ALL"
              ? "No products match your search or filter criteria."
              : "Add your first product to start selling on Instagram."
          }
        />
      ) : (
        <FlatList
          data={products}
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
                <Text style={styles.footerLoaderText}>Loading more products...</Text>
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
  filterTabs: {
    flexDirection: "row",
    gap: Spacing.xs + 2,
    paddingTop: Spacing.sm,
    alignItems: "center",
  },
  filterTab: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  filterTabActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  catTabActive: {
    backgroundColor: Colors.emerald[50],
    borderColor: Colors.emerald[300],
  },
  filterTabText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  filterTabTextActive: {
    color: Colors.primary[700],
  },
  catTabTextActive: {
    color: Colors.emerald[700],
  },
  divider: {
    width: 1,
    height: 18,
    backgroundColor: Colors.border,
    marginHorizontal: 2,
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
