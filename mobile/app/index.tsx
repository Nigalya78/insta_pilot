import React, { useEffect } from "react";
import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "../src/stores/auth-store";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { Colors, Spacing, Typography } from "../src/theme";

export default function IndexScreen() {
  const isLoading = useAuthStore((s) => s.isLoading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const workspaces = useAuthStore((s) => s.workspaces);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const initWorkspace = useWorkspaceStore((s) => s.initWorkspace);

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace("/(auth)/login");
      return;
    }

    if (workspaces.length === 0) {
      router.replace("/(onboarding)/select-workspace");
      return;
    }

    if (!activeWorkspace) {
      initWorkspace(workspaces).then((selected) => {
        if (selected) {
          router.replace("/(tabs)/home");
        } else {
          router.replace("/(onboarding)/select-workspace");
        }
      });
      return;
    }

    router.replace("/(tabs)/home");
  }, [isLoading, isAuthenticated, workspaces, activeWorkspace, initWorkspace]);

  return (
    <View style={styles.container}>
      <View style={styles.brandBox}>
        <Text style={styles.logo}>✈️</Text>
        <Text style={styles.title}>InstaPilot</Text>
        <Text style={styles.subtitle}>AI-Powered Instagram Commerce</Text>
      </View>
      <ActivityIndicator size="small" color={Colors.primary[600]} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.slate[50],
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  brandBox: {
    alignItems: "center",
  },
  logo: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.h1,
    color: Colors.slate[900],
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: Spacing.xs,
  },
  spinner: {
    marginTop: Spacing.xxl,
  },
});

