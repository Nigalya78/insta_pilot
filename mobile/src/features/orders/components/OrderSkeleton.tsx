import React from "react";
import { View, StyleSheet } from "react-native";
import { Colors, Spacing, BorderRadius } from "../../../theme";

export function OrderSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.numBar} />
            <View style={styles.amtBar} />
          </View>
          <View style={styles.row}>
            <View style={styles.custBar} />
            <View style={styles.dateBar} />
          </View>
          <View style={styles.badgeRow}>
            <View style={styles.badge} />
            <View style={styles.badgeSmall} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  numBar: { width: 130, height: 14, borderRadius: 4, backgroundColor: Colors.slate[200] },
  amtBar: { width: 64, height: 14, borderRadius: 4, backgroundColor: Colors.slate[200] },
  custBar: { width: 110, height: 12, borderRadius: 4, backgroundColor: Colors.slate[100] },
  dateBar: { width: 85, height: 12, borderRadius: 4, backgroundColor: Colors.slate[100] },
  badgeRow: { flexDirection: "row", gap: Spacing.xs },
  badge: { width: 84, height: 18, borderRadius: BorderRadius.full, backgroundColor: Colors.slate[100] },
  badgeSmall: { width: 62, height: 18, borderRadius: BorderRadius.full, backgroundColor: Colors.slate[100] },
});
