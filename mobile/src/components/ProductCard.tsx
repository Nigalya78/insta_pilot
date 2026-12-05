import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Package } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { MobileProduct } from "../types";

interface ProductCardProps {
  product: MobileProduct;
  onPress: () => void;
}

export function ProductCard({ product, onPress }: ProductCardProps) {
  const stock = product.availableStock ?? (product as any)?.variants?.[0]?.inventory?.availableQuantity ?? 0;
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;
  const rawPrice = product.basePrice || (product as any)?.variants?.[0]?.sellingPrice || "0";
  const numPrice = parseFloat(rawPrice);
  const formattedPrice = isNaN(numPrice) ? "0.00" : numPrice.toLocaleString("en-IN");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.imagePlaceholder}>
        <Package size={24} color={Colors.slate[400]} />
      </View>

      <View style={styles.content}>
        <Text style={styles.name} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={styles.sku}>SKU: {product.sku}</Text>

        <View style={styles.footer}>
          <Text style={styles.price}>
            ₹{formattedPrice}
          </Text>

          <View
            style={[
              styles.stockBadge,
              isOutOfStock
                ? styles.outOfStock
                : isLowStock
                ? styles.lowStock
                : styles.inStock,
            ]}
          >
            <Text
              style={[
                styles.stockText,
                isOutOfStock
                  ? styles.outOfStockText
                  : isLowStock
                  ? styles.lowStockText
                  : styles.inStockText,
              ]}
            >
              {isOutOfStock
                ? "Out of stock"
                : `${stock} in stock`}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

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
  imagePlaceholder: {
    width: 52,
    height: 52,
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
  name: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  sku: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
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
  inStock: {
    backgroundColor: Colors.emerald[50],
  },
  inStockText: {
    color: Colors.emerald[700],
  },
  lowStock: {
    backgroundColor: Colors.amber[50],
  },
  lowStockText: {
    color: Colors.amber[600],
  },
  outOfStock: {
    backgroundColor: Colors.rose[50],
  },
  outOfStockText: {
    color: Colors.rose[600],
  },
  stockText: {
    ...Typography.micro,
    fontWeight: "700",
  },
});

