import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Package } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { PrimaryButton } from "./PrimaryButton";

interface EmptyStateProps {
  icon?: React.ReactNode;
  emoji?: string;
  title: string;
  description?: string;
  actionTitle?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionTitle,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        {icon ? icon : <Package size={28} color={Colors.slate[400]} />}
      </View>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {actionTitle && onAction && (
        <PrimaryButton
          title={actionTitle}
          onPress={onAction}
          style={styles.button}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
    marginVertical: Spacing.xl,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  emoji: {
    fontSize: 28,
  },
  title: {
    ...Typography.h3,
    color: Colors.slate[800],
    textAlign: "center",
  },
  description: {
    ...Typography.caption,
    color: Colors.slate[500],
    textAlign: "center",
    marginTop: Spacing.xs,
    maxWidth: 260,
  },
  button: {
    marginTop: Spacing.lg,
  },
});

