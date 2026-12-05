import React from "react";
import { View, StyleSheet } from "react-native";
import { Colors, Spacing, BorderRadius } from "../../../theme";

export function ProductSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.thumb} />
          <View style={styles.body}>
            <View style={styles.titleBar} />
            <View style={styles.metaBar} />
            <View style={styles.footerRow}>
              <View style={styles.priceBar} />
              <View style={styles.badgeBar} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.lg,
  },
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
  thumb: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[200],
    marginRight: Spacing.md,
  },
  body: {
    flex: 1,
  },
  titleBar: {
    width: "65%",
    height: 14,
    borderRadius: 4,
    backgroundColor: Colors.slate[200],
    marginBottom: 6,
  },
  metaBar: {
    width: "45%",
    height: 11,
    borderRadius: 4,
    backgroundColor: Colors.slate[100],
    marginBottom: 8,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  priceBar: {
    width: 60,
    height: 14,
    borderRadius: 4,
    backgroundColor: Colors.slate[200],
  },
  badgeBar: {
    width: 78,
    height: 16,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
});
