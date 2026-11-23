import React from "react";
import { View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { Colors, Spacing, Typography } from "../theme";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Loading..." }: LoadingStateProps) {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Colors.primary[600]} />
      {message ? <Text style={styles.text}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  text: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: Spacing.md,
  },
});

