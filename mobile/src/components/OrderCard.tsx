import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { MobileOrder } from "../types";
import { StatusBadge } from "./StatusBadge";

interface OrderCardProps {
  order: MobileOrder;
  onPress: () => void;
}

export function OrderCard({ order, onPress }: OrderCardProps) {
  const customerName = order.customer?.name || "Guest Customer";
  const dateFormatted = new Date(order.createdAt).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });

  const itemsPreview = (order.items || [])
    .map((i) => `${i.productNameSnapshot || (i as any).name || "Item"} (x${i.quantity})`)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.orderNumber}>{order.orderNumber}</Text>
          <Text style={styles.customerName}>{customerName}</Text>
        </View>
        <Text style={styles.amount}>₹{parseFloat(order.totalAmount).toLocaleString("en-IN")}</Text>
      </View>

      <Text style={styles.items} numberOfLines={1}>
        {itemsPreview || "No item snapshot"}
      </Text>

      <View style={styles.footer}>
        <View style={styles.badges}>
          <StatusBadge status={order.orderStatus} type="order" />
          <StatusBadge status={order.paymentStatus} type="payment" />
        </View>
        <Text style={styles.date}>{dateFormatted}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  pressed: {
    backgroundColor: Colors.slate[50],
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  orderNumber: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  customerName: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: "700",
    color: Colors.emerald[600],
  },
  items: {
    ...Typography.caption,
    color: Colors.slate[600],
    marginVertical: Spacing.sm,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
    paddingTop: Spacing.xs + 2,
  },
  badges: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  date: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
});

