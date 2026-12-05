import React from "react";
import { View, Text, StyleSheet, Pressable, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { Colors, Spacing, Typography } from "../../../src/theme";
import { LoadingState } from "../../../src/components/LoadingState";
import { useWorkspaceStore } from "../../../src/stores/workspace-store";
import {
  useProductDetail,
  useUpdateProduct,
} from "../../../src/features/products/hooks/use-products";
import { ProductForm } from "../../../src/features/products/components/ProductForm";

export default function EditProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data: product, isLoading } = useProductDetail(activeWorkspace?.slug, id);
  const updateMutation = useUpdateProduct(activeWorkspace?.slug, id);

  if (isLoading || !product) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Edit Product</Text>
        </View>
        <LoadingState message="Loading product..." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Edit {product.name}
        </Text>
      </View>

      <ProductForm
        mode="edit"
        userRole={activeWorkspace?.role}
        initialProduct={product}
        submitting={updateMutation.isPending}
        onSubmitForm={async (payload) => {
          try {
            await updateMutation.mutateAsync(payload);
            Alert.alert("Updated", "Product updated successfully.");
            router.back();
          } catch (err) {
            Alert.alert(
              "Update Failed",
              err instanceof Error ? err.message : "Could not update product."
            );
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    padding: Spacing.xs,
    marginRight: Spacing.sm,
  },
  headerTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    flex: 1,
  },
});
