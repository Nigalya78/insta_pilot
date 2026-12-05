import React, { useEffect } from "react";
import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { Redirect, useRootNavigationState } from "expo-router";
import { Sparkles } from "lucide-react-native";
import { useAuthStore } from "../src/stores/auth-store";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { Colors, Spacing, Typography } from "../src/theme";

export default function IndexScreen() {
  const rootNavigationState = useRootNavigationState();
  const isLoading = useAuthStore((s) => s.isLoading);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const workspaces = useAuthStore((s) => s.workspaces);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const initWorkspace = useWorkspaceStore((s) => s.initWorkspace);

  useEffect(() => {
    if (!isLoading && isAuthenticated && workspaces.length > 0 && !activeWorkspace) {
      initWorkspace(workspaces);
    }
  }, [isLoading, isAuthenticated, workspaces, activeWorkspace, initWorkspace]);

  if (rootNavigationState?.key && !isLoading) {
    if (!isAuthenticated) {
      return <Redirect href="/(auth)/login" />;
    }
    if (workspaces.length === 0) {
      return <Redirect href="/(onboarding)/select-workspace" />;
    }
    if (activeWorkspace) {
      return <Redirect href="/(tabs)/home" />;
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.brandBox}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: Colors.primary[600], alignItems: "center", justifyContent: "center", marginBottom: Spacing.md }}>
          <Sparkles size={28} color="#ffffff" />
        </View>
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

