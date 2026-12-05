import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { router } from "expo-router";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { useThemeColors } from "../theme/use-theme";
import { useWorkspaceStore } from "../stores/workspace-store";

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightAction?: React.ReactNode;
  showWorkspaceBadge?: boolean;
}

export function AppHeader({
  title,
  subtitle,
  showBack = false,
  rightAction,
  showWorkspaceBadge = false,
}: AppHeaderProps) {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const theme = useThemeColors();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.card, borderBottomColor: theme.border },
      ]}
    >
      <View style={styles.leftRow}>
        {showBack && (
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            hitSlop={8}
            accessibilityLabel="Go back"
            accessibilityRole="button"
          >
            <ArrowLeft size={22} color={theme.text} />
          </Pressable>
        )}
        <View style={styles.titleContainer}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: theme.textMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : showWorkspaceBadge && activeWorkspace ? (
            <Text style={styles.workspaceName} numberOfLines={1}>
              /{activeWorkspace.slug} • {activeWorkspace.category.replace("_", " ")}
            </Text>
          ) : null}
        </View>
      </View>

      {rightAction && <View style={styles.rightAction}>{rightAction}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  leftRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  backButton: {
    marginRight: Spacing.md,
    padding: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  pressed: {
    opacity: 0.6,
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    ...Typography.h2,
    color: Colors.slate[900],
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
  },
  workspaceName: {
    ...Typography.captionBold,
    color: Colors.primary[600],
    marginTop: 1,
  },
  rightAction: {
    marginLeft: Spacing.sm,
  },
});

