import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Image,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import {
  ArrowLeft,
  Layers,
  Tag,
  Edit3,
  Archive,
  ImagePlus,
  Star,
  Trash2,
  ArrowLeftRight,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { canManageCatalogue, canViewCostPrice } from "../../src/utils/rbac";
import {
  useProductDetail,
  useArchiveProduct,
  formatProductPriceRange,
} from "../../src/features/products/hooks/use-products";
import { productsFeatureApi } from "../../src/features/products/services/products-api";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const queryClient = useQueryClient();

  const canEdit = canManageCatalogue(activeWorkspace?.role);
  const showCost = canViewCostPrice(activeWorkspace?.role);

  const { data: product, isLoading } = useProductDetail(activeWorkspace?.slug, id);
  const archiveMutation = useArchiveProduct(activeWorkspace?.slug, id);

  const [uploadingImage, setUploadingImage] = useState(false);

  const invalidateProduct = () => {
    queryClient.invalidateQueries({
      queryKey: ["mobile_product_detail", activeWorkspace?.slug, id],
    });
    queryClient.invalidateQueries({
      queryKey: ["mobile_products", activeWorkspace?.slug],
    });
  };

  const handlePickAndUploadImage = async () => {
    if (!activeWorkspace?.slug || !id) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Please grant photo library access to upload product images."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
      Alert.alert("Image Too Large", "Maximum allowed image size is 5 MB.");
      return;
    }

    setUploadingImage(true);
    try {
      const isPrimary = (product?.images?.length || 0) === 0;
      await productsFeatureApi.uploadImage(
        activeWorkspace.slug,
        id,
        {
          uri: asset.uri,
          name: asset.fileName || `product_${Date.now()}.jpg`,
          type: asset.mimeType || "image/jpeg",
        },
        isPrimary
      );
      invalidateProduct();
      Alert.alert("Uploaded", "Product image uploaded successfully.");
    } catch (err) {
      Alert.alert(
        "Upload Failed",
        err instanceof Error ? err.message : "Could not upload image."
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSetPrimary = async (imageId: string) => {
    if (!activeWorkspace?.slug || !id) return;
    try {
      await productsFeatureApi.setPrimaryImage(activeWorkspace.slug, id, imageId);
      invalidateProduct();
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not set primary image."
      );
    }
  };

  const handleMoveImageLeft = async (index: number) => {
    if (!activeWorkspace?.slug || !id || !product?.images || index <= 0) return;
    const reordered = [...product.images];
    const temp = reordered[index - 1];
    reordered[index - 1] = reordered[index];
    reordered[index] = temp;

    try {
      await productsFeatureApi.reorderImages(
        activeWorkspace.slug,
        id,
        reordered.map((img, idx) => ({ id: img.id, displayOrder: idx }))
      );
      invalidateProduct();
    } catch (err) {
      Alert.alert(
        "Reorder Failed",
        err instanceof Error ? err.message : "Could not reorder images."
      );
    }
  };

  const handleDeleteImage = (imageId: string) => {
    if (!activeWorkspace?.slug || !id) return;
    Alert.alert("Remove Image", "Delete this product image?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await productsFeatureApi.deleteImage(activeWorkspace.slug, id, imageId);
            invalidateProduct();
          } catch (err) {
            Alert.alert(
              "Delete Failed",
              err instanceof Error ? err.message : "Could not delete image."
            );
          }
        },
      },
    ]);
  };

  const handleArchive = () => {
    Alert.alert(
      "Archive Product",
      `Are you sure you want to archive "${product?.name}"? It will no longer be active for AI/customer sales.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Archive",
          style: "destructive",
          onPress: async () => {
            try {
              await archiveMutation.mutateAsync();
              Alert.alert("Archived", "Product archived successfully.");
            } catch (err) {
              Alert.alert(
                "Archive Failed",
                err instanceof Error ? err.message : "Could not archive product."
              );
            }
          },
        },
      ]
    );
  };

  if (isLoading || !product) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Product Detail</Text>
        </View>
        <LoadingState message="Loading product information..." />
      </SafeAreaView>
    );
  }

  const priceDisplay = formatProductPriceRange(product);
  const images = product.images || [];
  const variants = product.variants || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {product.name}
        </Text>
        {canEdit && (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push(`/product/${product.id}/edit` as any)}
              style={styles.iconBtn}
              accessibilityLabel="Edit product"
            >
              <Edit3 size={18} color={Colors.primary[600]} />
            </Pressable>
            {product.status !== "ARCHIVED" && (
              <Pressable
                onPress={handleArchive}
                style={styles.iconBtn}
                accessibilityLabel="Archive product"
              >
                <Archive size={18} color={Colors.rose[600]} />
              </Pressable>
            )}
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Images Gallery */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Product Images ({images.length})</Text>
            {canEdit && (
              <Pressable
                onPress={handlePickAndUploadImage}
                disabled={uploadingImage}
                style={styles.uploadBtn}
              >
                {uploadingImage ? (
                  <ActivityIndicator size="small" color={Colors.primary[600]} />
                ) : (
                  <>
                    <ImagePlus size={14} color={Colors.primary[600]} />
                    <Text style={styles.uploadBtnText}>Add Photo</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>

          {images.length === 0 ? (
            <View style={styles.noImageBox}>
              <Text style={styles.noImageText}>No product images uploaded yet.</Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryRow}
            >
              {images.map((img, idx) => (
                <View key={img.id} style={styles.imageTile}>
                  <Image
                    source={{ uri: img.imageUrl }}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                  {img.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryBadgeText}>Primary</Text>
                    </View>
                  )}
                  {canEdit && (
                    <View style={styles.imageControls}>
                      {!img.isPrimary && (
                        <Pressable
                          onPress={() => handleSetPrimary(img.id)}
                          style={styles.imgCtrlBtn}
                        >
                          <Star size={12} color={Colors.amber[600]} />
                        </Pressable>
                      )}
                      {idx > 0 && (
                        <Pressable
                          onPress={() => handleMoveImageLeft(idx)}
                          style={styles.imgCtrlBtn}
                        >
                          <ArrowLeftRight size={12} color={Colors.slate[700]} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => handleDeleteImage(img.id)}
                        style={styles.imgCtrlBtn}
                      >
                        <Trash2 size={12} color={Colors.rose[600]} />
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Main Info Card */}
        <View style={styles.card}>
          <View style={styles.infoTopRow}>
            <Text style={styles.name}>{product.name}</Text>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>{product.status}</Text>
            </View>
          </View>
          <Text style={styles.price}>{priceDisplay}</Text>
          <View style={styles.categoryRow}>
            <Tag size={13} color={Colors.slate[500]} />
            <Text style={styles.categoryText}>{product.category}</Text>
          </View>
          {product.description ? (
            <Text style={styles.description}>{product.description}</Text>
          ) : null}
          <Text style={styles.timestampText}>
            Updated {new Date(product.updatedAt).toLocaleDateString()}
          </Text>
        </View>

        {/* Variants Section */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.titleIconRow}>
              <Layers size={16} color={Colors.slate[700]} />
              <Text style={styles.sectionTitle}>Variants ({variants.length})</Text>
            </View>
          </View>

          {variants.map((v) => {
            const inv = v.inventory;
            const tracking = inv?.trackingMode || "TRACK_QUANTITY";
            const physical = inv?.physicalQuantity ?? 0;
            const reserved = inv?.reservedQuantity ?? 0;
            const available = Math.max(0, physical - reserved);
            const optionEntries = Object.entries(v.options || {}).filter(
              ([, val]) => val !== null && val !== undefined && String(val).trim() !== ""
            );

            return (
              <View key={v.id} style={styles.variantCard}>
                <View style={styles.variantTop}>
                  <View style={styles.variantInfo}>
                    <Text style={styles.variantName}>{v.variantName}</Text>
                    <Text style={styles.variantSku}>SKU: {v.sku}</Text>
                  </View>
                  <View style={styles.variantPriceCol}>
                    <Text style={styles.variantPrice}>
                      ₹{parseFloat(v.price).toLocaleString("en-IN")}
                    </Text>
                    {v.compareAtPrice ? (
                      <Text style={styles.comparePrice}>
                        ₹{parseFloat(v.compareAtPrice).toLocaleString("en-IN")}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {optionEntries.length > 0 && (
                  <View style={styles.optionsRow}>
                    {optionEntries.map(([k, val]) => (
                      <View key={k} style={styles.optionChip}>
                        <Text style={styles.optionChipText}>
                          {k}: {String(val)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                {showCost && v.costPrice ? (
                  <Text style={styles.costText}>
                    Cost Price: ₹{parseFloat(v.costPrice).toLocaleString("en-IN")}
                  </Text>
                ) : null}

                <View style={styles.invFooter}>
                  <View style={styles.trackingBadge}>
                    <Text style={styles.trackingText}>
                      {tracking === "TRACK_QUANTITY"
                        ? "Tracked Stock"
                        : tracking === "MADE_TO_ORDER"
                        ? "Made to Order"
                        : "Untracked"}
                    </Text>
                  </View>

                  {tracking === "TRACK_QUANTITY" ? (
                    <Text style={styles.stockText}>
                      Avail: {available} (Phys: {physical}, Res: {reserved})
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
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
  backButton: {
    padding: Spacing.xs,
    marginRight: Spacing.sm,
  },
  headerTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    flex: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  iconBtn: {
    padding: Spacing.xs + 2,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  titleIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[800],
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  uploadBtnText: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  noImageBox: {
    paddingVertical: Spacing.lg,
    alignItems: "center",
    backgroundColor: Colors.slate[50],
    borderRadius: BorderRadius.md,
  },
  noImageText: {
    ...Typography.caption,
    color: Colors.slate[400],
  },
  galleryRow: {
    gap: Spacing.sm,
  },
  imageTile: {
    width: 112,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
  },
  galleryImage: {
    width: 112,
    height: 112,
  },
  primaryBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  primaryBadgeText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
  imageControls: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 6,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  imgCtrlBtn: {
    padding: 4,
  },
  infoTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  name: {
    ...Typography.h2,
    color: Colors.slate[900],
    flex: 1,
  },
  statusBadge: {
    backgroundColor: Colors.slate[100],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  statusText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.slate[700],
  },
  price: {
    ...Typography.h2,
    color: Colors.primary[700],
    marginTop: Spacing.xs,
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: Spacing.xs,
  },
  categoryText: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
  description: {
    ...Typography.body,
    color: Colors.slate[700],
    marginTop: Spacing.md,
    lineHeight: 20,
  },
  timestampText: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: Spacing.md,
  },
  variantCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[50],
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.sm,
  },
  variantTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  variantInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  variantName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  variantSku: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  variantPriceCol: {
    alignItems: "flex-end",
  },
  variantPrice: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  comparePrice: {
    ...Typography.micro,
    color: Colors.slate[400],
    textDecorationLine: "line-through",
  },
  optionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: Spacing.xs + 2,
  },
  optionChip: {
    backgroundColor: Colors.card,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  optionChipText: {
    ...Typography.micro,
    color: Colors.slate[700],
  },
  costText: {
    ...Typography.caption,
    color: Colors.slate[600],
    marginTop: Spacing.xs,
  },
  invFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[200],
  },
  trackingBadge: {
    backgroundColor: Colors.primary[50],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  trackingText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.primary[700],
  },
  stockText: {
    ...Typography.captionBold,
    color: Colors.slate[700],
  },
});
