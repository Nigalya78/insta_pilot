import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Layers, Tag, Info, AlertTriangle } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { productsApi } from "../../src/services/api/products";

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data, isLoading } = useQuery({
    queryKey: ["mobile_product_detail", activeWorkspace?.slug, id],
    queryFn: () => productsApi.getById(activeWorkspace!.slug, id!),
    enabled: !!activeWorkspace?.slug && !!id,
  });

  const rawProduct: any = (data as any)?.product ?? data;
  const product = rawProduct?.id ? rawProduct : null;

  if (isLoading || !product) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Product Detail</Text>
        </View>
        <LoadingState message="Loading product information..." />
      </SafeAreaView>
    );
  }

  const primaryVariant = product.variants?.[0];
  const sku = product.sku || primaryVariant?.sku || "N/A";
  const price = parseFloat(product.basePrice || primaryVariant?.sellingPrice || 0);
  const availableStock =
    product.availableStock ??
    primaryVariant?.inventory?.availableQuantity ??
    product.inventory?.[0]?.availableQuantity ??
    0;

  const isLowStock = availableStock > 0 && availableStock <= 5;
  const isOutOfStock = availableStock <= 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {product.name}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Main Info Card */}
        <View style={styles.card}>
          <View style={styles.heroRow}>
            <View style={styles.imageBox}>
              <Text style={styles.imageEmoji}>🛍️</Text>
            </View>
            <View style={styles.heroInfo}>
              <Text style={styles.name}>{product.name}</Text>
              <Text style={styles.sku}>SKU: {sku}</Text>
              <Text style={styles.price}>
                ₹{isNaN(price) ? "0.00" : price.toLocaleString("en-IN")}
              </Text>
            </View>
          </View>

          {/* Stock banner */}
          <View
            style={[
              styles.stockBanner,
              isOutOfStock
                ? styles.stockBannerRed
                : isLowStock
                ? styles.stockBannerYellow
                : styles.stockBannerGreen,
            ]}
          >
            {isOutOfStock ? (
              <AlertTriangle size={16} color={Colors.rose[700]} />
            ) : isLowStock ? (
              <AlertTriangle size={16} color={Colors.amber[700]} />
            ) : (
              <Layers size={16} color={Colors.emerald[700]} />
            )}
            <Text
              style={[
                styles.stockBannerText,
                isOutOfStock
                  ? styles.stockTextRed
                  : isLowStock
                  ? styles.stockTextYellow
                  : styles.stockTextGreen,
              ]}
            >
              {isOutOfStock
                ? "Out of Stock"
                : isLowStock
                ? `Low Stock Alert (${availableStock} remaining)`
                : `In Stock: ${availableStock} units available`}
            </Text>
          </View>
        </View>

        {/* Description Card */}
        {product.description && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Info size={16} color={Colors.primary[600]} />
              <Text style={styles.cardTitle}>Description</Text>
            </View>
            <Text style={styles.descriptionText}>{product.description}</Text>
          </View>
        )}

        {/* Variants Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Tag size={16} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>
              Variants ({product.variants?.length || 0})
            </Text>
          </View>

          {(!product.variants || product.variants.length === 0) ? (
            <Text style={styles.emptyVariantsText}>
              No specific variants defined. This is a single SKU product.
            </Text>
          ) : (
            product.variants.map((v: any, idx: number) => (
              <View
                key={v.id || idx}
                style={[
                  styles.variantRow,
                  idx !== (product.variants?.length || 0) - 1 && styles.variantBorder,
                ]}
              >
                <View style={styles.variantInfo}>
                  <Text style={styles.variantName}>{v.name || v.title}</Text>
                  <Text style={styles.variantSku}>SKU: {v.sku}</Text>
                </View>
                <View style={styles.variantRight}>
                  <Text style={styles.variantPrice}>
                    ₹{parseFloat(v.price || product.basePrice).toLocaleString("en-IN")}
                  </Text>
                  <Text style={styles.variantStock}>
                    {v.stock !== undefined ? `${v.stock} in stock` : "Available"}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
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
    flex: 1,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  imageBox: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  imageEmoji: {
    fontSize: 28,
  },
  heroInfo: {
    flex: 1,
  },
  name: {
    ...Typography.subheading,
    color: Colors.slate[900],
  },
  sku: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
  price: {
    ...Typography.subheading,
    fontWeight: "700",
    color: Colors.primary[700],
    marginTop: 4,
  },
  stockBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  stockBannerGreen: {
    backgroundColor: Colors.emerald[50],
  },
  stockBannerYellow: {
    backgroundColor: Colors.amber[50],
  },
  stockBannerRed: {
    backgroundColor: Colors.rose[50],
  },
  stockBannerText: {
    ...Typography.micro,
    fontWeight: "700",
  },
  stockTextGreen: {
    color: Colors.emerald[700],
  },
  stockTextYellow: {
    color: Colors.amber[700],
  },
  stockTextRed: {
    color: Colors.rose[700],
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: Spacing.xs,
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  descriptionText: {
    ...Typography.body,
    color: Colors.slate[600],
    lineHeight: 20,
  },
  emptyVariantsText: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontStyle: "italic",
    paddingVertical: Spacing.xs,
  },
  variantRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  variantBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  variantInfo: {
    flex: 1,
  },
  variantName: {
    ...Typography.body,
    fontWeight: "600",
    color: Colors.slate[900],
  },
  variantSku: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
  variantRight: {
    alignItems: "flex-end",
  },
  variantPrice: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  variantStock: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
});

