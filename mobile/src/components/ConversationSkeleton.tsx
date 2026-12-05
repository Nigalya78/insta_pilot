import React from "react";
import { View, StyleSheet } from "react-native";
import { Colors, Spacing, BorderRadius } from "../theme";

export function ConversationSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View style={styles.avatar} />
          <View style={styles.content}>
            <View style={styles.topRow}>
              <View style={styles.nameBar} />
              <View style={styles.timeBar} />
            </View>
            <View style={styles.previewBar} />
            <View style={styles.badgeRow}>
              <View style={styles.badge} />
              <View style={styles.badgeSmall} />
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
    padding: Spacing.md,
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    alignItems: "center",
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[200],
    marginRight: Spacing.md,
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  nameBar: {
    width: "55%",
    height: 14,
    borderRadius: 4,
    backgroundColor: Colors.slate[200],
  },
  timeBar: {
    width: 36,
    height: 10,
    borderRadius: 4,
    backgroundColor: Colors.slate[100],
  },
  previewBar: {
    width: "85%",
    height: 12,
    borderRadius: 4,
    backgroundColor: Colors.slate[100],
    marginBottom: 8,
  },
  badgeRow: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  badge: {
    width: 64,
    height: 18,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  badgeSmall: {
    width: 36,
    height: 18,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
});
