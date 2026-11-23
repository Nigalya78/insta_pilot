import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";

interface StatusBadgeProps {
  status: string;
  type?: "order" | "payment" | "control_mode" | "language";
}

export function StatusBadge({ status, type = "order" }: StatusBadgeProps) {
  const safeStatus = status || "";
  let bgColor = Colors.slate[100];
  let textColor = Colors.slate[700];
  let label = safeStatus ? safeStatus.replace(/_/g, " ") : "—";

  if (type === "control_mode") {
    if (safeStatus === "AI_ACTIVE") {
      bgColor = Colors.primary[50];
      textColor = Colors.primary[700];
      label = "🤖 AI Active";
    } else if (safeStatus === "HUMAN_ACTIVE") {
      bgColor = Colors.emerald[50];
      textColor = Colors.emerald[700];
      label = "👤 Team Takeover";
    } else {
      bgColor = Colors.amber[50];
      textColor = Colors.amber[600];
      label = "⏸️ Paused";
    }
  } else if (type === "payment") {
    if (safeStatus === "PAID") {
      bgColor = Colors.emerald[50];
      textColor = Colors.emerald[700];
    } else if (safeStatus === "UNPAID") {
      bgColor = Colors.amber[50];
      textColor = Colors.amber[600];
    } else if (safeStatus === "REFUNDED") {
      bgColor = Colors.rose[50];
      textColor = Colors.rose[600];
    }
  } else if (type === "language") {
    bgColor = "#f0f9ff";
    textColor = "#0369a1";
    label = `🌐 ${safeStatus.toUpperCase()}`;
  } else {
    // Default Order Status
    switch (safeStatus) {
      case "SHIPPED":
      case "DELIVERED":
        bgColor = Colors.emerald[50];
        textColor = Colors.emerald[700];
        break;
      case "PROCESSING":
      case "READY_TO_SHIP":
      case "APPROVED":
        bgColor = Colors.primary[50];
        textColor = Colors.primary[700];
        break;
      case "PENDING_APPROVAL":
      case "DRAFT":
        bgColor = Colors.amber[50];
        textColor = Colors.amber[600];
        break;
      case "CANCELLED":
      case "REJECTED":
        bgColor = Colors.rose[50];
        textColor = Colors.rose[600];
        break;
    }
  }

  return (
    <View style={[styles.badge, { backgroundColor: bgColor }]}>
      <Text style={[styles.text, { color: textColor }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    alignSelf: "flex-start",
  },
  text: {
    ...Typography.micro,
    fontWeight: "700",
  },
});

