import React from "react";
import { View, Text, StyleSheet, Pressable, Image } from "react-native";
import { Package } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { ProductItem } from "../types";
import {
  formatProductPriceRange,
  getProductStockSummary,
} from "../hooks/use-products";

interface ProductCardProps {
  product: ProductItem;
  onPress: () => void;
}

export const ProductCard = React.memo(function ProductCard({
  product,
  onPress,
}: ProductCardProps) {
  const primaryImage =
    product.images?.find((img) => img.isPrimary) || product.images?.[0];
  const priceDisplay = formatProductPriceRange(product);
  const stockSummary = getProductStockSummary(product);
  const variantCount = product.variants?.length || 0;
  const primarySku = product.variants?.[0]?.sku || "—";

  const badgeColors = {
    in_stock: { bg: Colors.emerald[50], text: Colors.emerald[700] },
    low_stock: { bg: Colors.amber[50], text: Colors.amber[700] },
    out_of_stock: { bg: Colors.rose[50], text: Colors.rose[600] },
    mto: { bg: Colors.indigo[50], text: Colors.indigo[700] },
    untracked: { bg: Colors.slate[100], text: Colors.slate[600] },
  }[stockSummary.tone];

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {primaryImage?.imageUrl ? (
        <Image
          source={{ uri: primaryImage.imageUrl }}
          style={styles.image}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Package size={24} color={Colors.slate[400]} />
        </View>
      )}

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {product.name}
          </Text>
          {product.status !== "ACTIVE" && (
            <View
              style={[
                styles.statusChip,
                product.status === "ARCHIVED"
                  ? styles.statusArchived
                  : styles.statusDraft,
              ]}
            >
              <Text style={styles.statusChipText}>{product.status}</Text>
            </View>
          )}
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {product.category} ·{" "}
          {variantCount > 1
            ? `${variantCount} variants`
            : `SKU: ${primarySku}`}
        </Text>

        <View style={styles.footer}>
          <Text style={styles.price}>{priceDisplay}</Text>

          <View style={[styles.stockBadge, { backgroundColor: badgeColors.bg }]}>
            <Text style={[styles.stockText, { color: badgeColors.text }]}>
              {stockSummary.label}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    alignItems: "center",
  },
  pressed: {
    backgroundColor: Colors.slate[50],
  },
  image: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.md,
    marginRight: Spacing.md,
    backgroundColor: Colors.slate[100],
  },
  imagePlaceholder: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  imagePlaceholderText: {
    fontSize: 22,
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.xs,
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
    flex: 1,
  },
  statusChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  statusDraft: {
    backgroundColor: Colors.amber[100],
  },
  statusArchived: {
    backgroundColor: Colors.slate[200],
  },
  statusChipText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.slate[700],
  },
  meta: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs + 2,
  },
  price: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  stockBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  stockText: {
    ...Typography.micro,
    fontWeight: "700",
  },
});
