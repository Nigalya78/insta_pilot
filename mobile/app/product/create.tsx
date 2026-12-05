import React, { useState } from "react";
import { View, Text, StyleSheet, Pressable, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { Colors, Spacing, Typography } from "../../src/theme";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useCreateProduct } from "../../src/features/products/hooks/use-products";
import {
  ProductForm,
  SelectedLocalImage,
} from "../../src/features/products/components/ProductForm";
import { productsFeatureApi } from "../../src/features/products/services/products-api";

export default function CreateProductScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const createMutation = useCreateProduct(activeWorkspace?.slug);
  const [uploadingImages, setUploadingImages] = useState(false);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Add New Product</Text>
      </View>

      <ProductForm
        mode="create"
        userRole={activeWorkspace?.role}
        submitting={createMutation.isPending || uploadingImages}
        onSubmitForm={async (payload, images: SelectedLocalImage[]) => {
          if (!activeWorkspace?.slug) return;
          try {
            const res = await createMutation.mutateAsync(payload);
            const createdId = res.product.id;

            let failedUploads = 0;
            if (images.length > 0) {
              setUploadingImages(true);
              for (const img of images) {
                try {
                  await productsFeatureApi.uploadImage(
                    activeWorkspace.slug,
                    createdId,
                    img,
                    img.isPrimary
                  );
                } catch {
                  failedUploads++;
                }
              }
              setUploadingImages(false);
            }

            if (failedUploads > 0) {
              Alert.alert(
                "Product Created (Partial Image Upload)",
                `Product was created, but ${failedUploads} image(s) failed to upload. You can retry on the Product Detail screen.`
              );
            } else {
              Alert.alert("Success", "Product created successfully.");
            }
            router.replace(`/product/${createdId}` as any);
          } catch (err) {
            Alert.alert(
              "Creation Failed",
              err instanceof Error ? err.message : "Could not create product."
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
  },
});
