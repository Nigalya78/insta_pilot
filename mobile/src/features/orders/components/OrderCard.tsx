import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Truck } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { StatusBadge } from "../../../components/StatusBadge";
import { OrderListItem } from "../types";

interface OrderCardProps {
  order: OrderListItem;
  onPress: () => void;
}

export const OrderCard = React.memo(function OrderCard({
  order,
  onPress,
}: OrderCardProps) {
  const itemCount =
    order.items?.reduce((acc, item) => acc + item.quantity, 0) || 0;
  const latestShipment = order.shipments?.[0];
  const dateLabel = new Date(order.createdAt).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <Text style={styles.orderNumber}>{order.orderNumber}</Text>
        <Text style={styles.amount}>
          ₹{parseFloat(order.totalAmount || "0").toLocaleString("en-IN")}
        </Text>
      </View>

      <View style={styles.midRow}>
        <Text style={styles.customerName} numberOfLines={1}>
          {order.customer?.name || "Guest Customer"}
        </Text>
        <Text style={styles.metaText}>
          {itemCount} {itemCount === 1 ? "item" : "items"} · {dateLabel}
        </Text>
      </View>

      <View style={styles.badgeRow}>
        <StatusBadge status={order.orderStatus} type="order" />
        <StatusBadge status={order.paymentStatus} type="payment" />
        {latestShipment?.status ? (
          <View style={styles.shipPill}>
            <Truck size={10} color={Colors.slate[600]} />
            <Text style={styles.shipText}>{latestShipment.status}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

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
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  orderNumber: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  amount: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  midRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
    marginBottom: Spacing.sm,
  },
  customerName: {
    ...Typography.captionBold,
    color: Colors.slate[700],
    flex: 1,
    marginRight: Spacing.sm,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.slate[400],
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    alignItems: "center",
  },
  shipPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  shipText: {
    ...Typography.micro,
    color: Colors.slate[600],
    fontWeight: "600",
  },
});
