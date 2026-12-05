import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from "react-native";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { createZodResolver } from "../../../utils/zod-resolver";
import * as ImagePicker from "expo-image-picker";
import { Plus, Trash2, ImagePlus, CheckCircle } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { PrimaryButton } from "../../../components/PrimaryButton";
import {
  productFormSchema,
  ProductFormValues,
} from "../schemas";
import { InventoryTrackingMode, ProductItem, ProductStatus } from "../types";
import { UpsertVariantPayload } from "../services/products-api";
import { canViewCostPrice } from "../../../utils/rbac";

export interface SelectedLocalImage {
  uri: string;
  name: string;
  type: string;
  isPrimary: boolean;
}

interface ProductFormProps {
  mode: "create" | "edit";
  userRole?: string | null;
  initialProduct?: ProductItem;
  submitting: boolean;
  onSubmitForm: (
    payload: {
      name: string;
      category: string;
      description?: string | null;
      status: ProductStatus;
      variants: UpsertVariantPayload[];
    },
    selectedImages: SelectedLocalImage[]
  ) => Promise<void>;
}

const TRACKING_MODES: Array<{ id: InventoryTrackingMode; label: string }> = [
  { id: "TRACK_QUANTITY", label: "Track Stock" },
  { id: "MADE_TO_ORDER", label: "Made to Order" },
  { id: "NOT_TRACKED", label: "Not Tracked" },
];

const STATUS_OPTIONS: Array<{ id: ProductStatus; label: string }> = [
  { id: "ACTIVE", label: "Active" },
  { id: "DRAFT", label: "Draft" },
  { id: "ARCHIVED", label: "Archived" },
];

export function ProductForm({
  mode,
  userRole,
  initialProduct,
  submitting,
  onSubmitForm,
}: ProductFormProps) {
  const showCost = canViewCostPrice(userRole);
  const [selectedImages, setSelectedImages] = useState<SelectedLocalImage[]>([]);

  const defaultVariants: ProductFormValues["variants"] =
    initialProduct?.variants && initialProduct.variants.length > 0
      ? initialProduct.variants.map((v) => {
          const entries = Object.entries(v.options || {});
          const [optKey, optVal] = entries[0] || ["", ""];
          return {
            id: v.id,
            variantName: v.variantName,
            sku: v.sku,
            price: String(v.price ?? ""),
            compareAtPrice: v.compareAtPrice ? String(v.compareAtPrice) : "",
            costPrice: v.costPrice ? String(v.costPrice) : "",
            optionKey: optKey ? String(optKey) : "",
            optionValue: optVal !== undefined && optVal !== null ? String(optVal) : "",
            trackingMode: v.inventory?.trackingMode || "TRACK_QUANTITY",
            physicalQuantity: String(v.inventory?.physicalQuantity ?? 0),
            lowStockThreshold: String(v.inventory?.lowStockThreshold ?? 5),
          };
        })
      : [
          {
            variantName: "Default",
            sku: "",
            price: "",
            compareAtPrice: "",
            costPrice: "",
            optionKey: "",
            optionValue: "",
            trackingMode: "TRACK_QUANTITY",
            physicalQuantity: "10",
            lowStockThreshold: "5",
          },
        ];

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: createZodResolver(productFormSchema),
    defaultValues: {
      name: initialProduct?.name || "",
      category: initialProduct?.category || "",
      description: initialProduct?.description || "",
      status: initialProduct?.status || "ACTIVE",
      variants: defaultVariants,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "variants",
  });

  const watchedVariants = watch("variants");

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Please grant photo library access to pick product images."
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
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      Alert.alert("Image Too Large", "Maximum allowed image size is 5 MB.");
      return;
    }

    setSelectedImages((prev) => [
      ...prev,
      {
        uri: asset.uri,
        name: asset.fileName || `product_${Date.now()}.jpg`,
        type: asset.mimeType || "image/jpeg",
        isPrimary: prev.length === 0,
      },
    ]);
  };

  const handleFormSubmit = async (values: ProductFormValues) => {
    const variantsPayload: UpsertVariantPayload[] = values.variants.map((v) => {
      const options: Record<string, unknown> = {};
      if (v.optionKey?.trim() && v.optionValue?.trim()) {
        options[v.optionKey.trim()] = v.optionValue.trim();
      }
      return {
        ...(v.id ? { id: v.id } : {}),
        sku: v.sku.trim(),
        variantName: v.variantName.trim(),
        options,
        price: v.price.trim(),
        compareAtPrice: v.compareAtPrice?.trim() ? v.compareAtPrice.trim() : null,
        ...(showCost
          ? { costPrice: v.costPrice?.trim() ? v.costPrice.trim() : null }
          : {}),
        isActive: true,
        ...(mode === "create"
          ? {
              inventory: {
                trackingMode: v.trackingMode,
                physicalQuantity:
                  v.trackingMode === "TRACK_QUANTITY"
                    ? parseInt(v.physicalQuantity || "0", 10)
                    : 0,
                lowStockThreshold: parseInt(v.lowStockThreshold || "5", 10),
              },
            }
          : {}),
      };
    });

    await onSubmitForm(
      {
        name: values.name.trim(),
        category: values.category.trim(),
        description: values.description?.trim() || null,
        status: values.status,
        variants: variantsPayload,
      },
      selectedImages
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={true}
      >
        {/* Section 1: Basic Info */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>1. Basic Information</Text>

          <Text style={styles.label}>Product Name *</Text>
          <Controller
            control={control}
            name="name"
            render={({ field: { value, onChange } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                placeholder="e.g. Banarasi Katan Silk Saree"
                placeholderTextColor={Colors.slate[400]}
                style={styles.input}
              />
            )}
          />
          {errors.name && <Text style={styles.errorText}>{errors.name.message}</Text>}

          <Text style={styles.label}>Category *</Text>
          <Controller
            control={control}
            name="category"
            render={({ field: { value, onChange } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                placeholder="e.g. Clothing, Jewellery, Food"
                placeholderTextColor={Colors.slate[400]}
                style={styles.input}
              />
            )}
          />
          {errors.category && (
            <Text style={styles.errorText}>{errors.category.message}</Text>
          )}

          <Text style={styles.label}>Description</Text>
          <Controller
            control={control}
            name="description"
            render={({ field: { value, onChange } }) => (
              <TextInput
                value={value || ""}
                onChangeText={onChange}
                placeholder="Describe material, care, or sizing..."
                placeholderTextColor={Colors.slate[400]}
                multiline
                style={[styles.input, styles.textArea]}
              />
            )}
          />

          <Text style={styles.label}>Status</Text>
          <Controller
            control={control}
            name="status"
            render={({ field: { value, onChange } }) => (
              <View style={styles.chipRow}>
                {STATUS_OPTIONS.filter((s) =>
                  mode === "create" ? s.id !== "ARCHIVED" : true
                ).map((s) => {
                  const active = value === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => onChange(s.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          />
        </View>

        {/* Section 2: Variants & Pricing */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>2. Variants & Pricing</Text>
            <Pressable
              onPress={() =>
                append({
                  variantName: `Variant ${fields.length + 1}`,
                  sku: "",
                  price: "",
                  compareAtPrice: "",
                  costPrice: "",
                  optionKey: "",
                  optionValue: "",
                  trackingMode: "TRACK_QUANTITY",
                  physicalQuantity: "0",
                  lowStockThreshold: "5",
                })
              }
              style={styles.addVariantBtn}
            >
              <Plus size={14} color={Colors.primary[700]} />
              <Text style={styles.addVariantText}>Add Variant</Text>
            </Pressable>
          </View>

          {fields.map((field, index) => {
            const vErr = errors.variants?.[index];
            const tracking = watchedVariants?.[index]?.trackingMode || "TRACK_QUANTITY";

            return (
              <View key={field.id} style={styles.variantBox}>
                <View style={styles.variantHeader}>
                  <Text style={styles.variantIndex}>Variant #{index + 1}</Text>
                  {fields.length > 1 && (
                    <Pressable onPress={() => remove(index)} style={styles.removeBtn}>
                      <Trash2 size={14} color={Colors.rose[600]} />
                    </Pressable>
                  )}
                </View>

                <Text style={styles.label}>Variant Name *</Text>
                <Controller
                  control={control}
                  name={`variants.${index}.variantName`}
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. Medium / Crimson, 250g"
                      placeholderTextColor={Colors.slate[400]}
                      style={styles.input}
                    />
                  )}
                />
                {vErr?.variantName && (
                  <Text style={styles.errorText}>{vErr.variantName.message}</Text>
                )}

                <Text style={styles.label}>SKU *</Text>
                <Controller
                  control={control}
                  name={`variants.${index}.sku`}
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. SAREE-RED-M"
                      placeholderTextColor={Colors.slate[400]}
                      autoCapitalize="characters"
                      style={styles.input}
                    />
                  )}
                />
                {vErr?.sku && <Text style={styles.errorText}>{vErr.sku.message}</Text>}

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Selling Price (₹) *</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.price`}
                      render={({ field: { value, onChange } }) => (
                        <TextInput
                          value={value}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          placeholder="1499"
                          placeholderTextColor={Colors.slate[400]}
                          style={styles.input}
                        />
                      )}
                    />
                    {vErr?.price && (
                      <Text style={styles.errorText}>{vErr.price.message}</Text>
                    )}
                  </View>

                  <View style={styles.col}>
                    <Text style={styles.label}>Compare-at (₹)</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.compareAtPrice`}
                      render={({ field: { value, onChange } }) => (
                        <TextInput
                          value={value || ""}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          placeholder="1999"
                          placeholderTextColor={Colors.slate[400]}
                          style={styles.input}
                        />
                      )}
                    />
                  </View>
                </View>

                {showCost && (
                  <>
                    <Text style={styles.label}>Cost Price (₹) — Admin/Owner only</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.costPrice`}
                      render={({ field: { value, onChange } }) => (
                        <TextInput
                          value={value || ""}
                          onChangeText={onChange}
                          keyboardType="decimal-pad"
                          placeholder="800"
                          placeholderTextColor={Colors.slate[400]}
                          style={styles.input}
                        />
                      )}
                    />
                  </>
                )}

                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Option Name</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.optionKey`}
                      render={({ field: { value, onChange } }) => (
                        <TextInput
                          value={value || ""}
                          onChangeText={onChange}
                          placeholder="e.g. Size / Weight"
                          placeholderTextColor={Colors.slate[400]}
                          style={styles.input}
                        />
                      )}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Option Value</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.optionValue`}
                      render={({ field: { value, onChange } }) => (
                        <TextInput
                          value={value || ""}
                          onChangeText={onChange}
                          placeholder="e.g. M / 250g"
                          placeholderTextColor={Colors.slate[400]}
                          style={styles.input}
                        />
                      )}
                    />
                  </View>
                </View>

                {mode === "create" && (
                  <>
                    <Text style={styles.label}>Inventory Tracking Mode</Text>
                    <Controller
                      control={control}
                      name={`variants.${index}.trackingMode`}
                      render={({ field: { value, onChange } }) => (
                        <View style={styles.chipRow}>
                          {TRACKING_MODES.map((tm) => {
                            const active = value === tm.id;
                            return (
                              <Pressable
                                key={tm.id}
                                onPress={() => onChange(tm.id)}
                                style={[styles.chip, active && styles.chipActive]}
                              >
                                <Text
                                  style={[
                                    styles.chipText,
                                    active && styles.chipTextActive,
                                  ]}
                                >
                                  {tm.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    />

                    {tracking === "TRACK_QUANTITY" && (
                      <View style={styles.twoCol}>
                        <View style={styles.col}>
                          <Text style={styles.label}>Initial Stock</Text>
                          <Controller
                            control={control}
                            name={`variants.${index}.physicalQuantity`}
                            render={({ field: { value, onChange } }) => (
                              <TextInput
                                value={value}
                                onChangeText={onChange}
                                keyboardType="number-pad"
                                placeholder="10"
                                placeholderTextColor={Colors.slate[400]}
                                style={styles.input}
                              />
                            )}
                          />
                        </View>
                        <View style={styles.col}>
                          <Text style={styles.label}>Low-Stock Alert</Text>
                          <Controller
                            control={control}
                            name={`variants.${index}.lowStockThreshold`}
                            render={({ field: { value, onChange } }) => (
                              <TextInput
                                value={value}
                                onChangeText={onChange}
                                keyboardType="number-pad"
                                placeholder="5"
                                placeholderTextColor={Colors.slate[400]}
                                style={styles.input}
                              />
                            )}
                          />
                        </View>
                      </View>
                    )}
                  </>
                )}
              </View>
            );
          })}
        </View>

        {/* Section 3: Images (on create; edit manages images on Product Detail) */}
        {mode === "create" && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>3. Product Images (Optional)</Text>
              <Pressable onPress={handlePickImage} style={styles.addVariantBtn}>
                <ImagePlus size={14} color={Colors.primary[700]} />
                <Text style={styles.addVariantText}>Pick Image</Text>
              </Pressable>
            </View>

            {selectedImages.length === 0 ? (
              <Text style={styles.helperText}>
                You can attach product photos now or add them later from Product Details.
              </Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.imgPreviewRow}
              >
                {selectedImages.map((img, idx) => (
                  <View key={img.uri} style={styles.imgTile}>
                    <Image source={{ uri: img.uri }} style={styles.imgThumb} />
                    {img.isPrimary && (
                      <View style={styles.primaryTag}>
                        <CheckCircle size={10} color="#ffffff" />
                        <Text style={styles.primaryTagText}>Primary</Text>
                      </View>
                    )}
                    <Pressable
                      onPress={() =>
                        setSelectedImages((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      style={styles.removeImgBtn}
                    >
                      <Text style={styles.removeImgText}>Remove</Text>
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        <PrimaryButton
          title={mode === "create" ? "Create Product" : "Save Product Changes"}
          onPress={handleSubmit(handleFormSubmit)}
          loading={submitting}
          style={styles.submitBtn}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl * 2,
  },
  sectionCard: {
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
  sectionTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginBottom: Spacing.xs,
  },
  label: {
    ...Typography.captionBold,
    color: Colors.slate[700],
    marginTop: Spacing.sm,
    marginBottom: 4,
  },
  input: {
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
    paddingHorizontal: Spacing.md,
    ...Typography.body,
    color: Colors.slate[900],
  },
  textArea: {
    height: 84,
    paddingTop: Spacing.sm,
    textAlignVertical: "top",
  },
  errorText: {
    ...Typography.caption,
    color: Colors.rose[600],
    marginTop: 3,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginTop: 2,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  chipActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  chipText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  chipTextActive: {
    color: Colors.primary[700],
  },
  addVariantBtn: {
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
  addVariantText: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  variantBox: {
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[50],
    borderWidth: 1,
    borderColor: Colors.border,
  },
  variantHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  variantIndex: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  removeBtn: {
    padding: 4,
  },
  twoCol: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  col: {
    flex: 1,
  },
  helperText: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
  imgPreviewRow: {
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  imgTile: {
    width: 100,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  imgThumb: {
    width: 100,
    height: 100,
  },
  primaryTag: {
    position: "absolute",
    top: 4,
    left: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  primaryTagText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
  removeImgBtn: {
    paddingVertical: 4,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  removeImgText: {
    ...Typography.micro,
    color: Colors.rose[600],
    fontWeight: "700",
  },
  submitBtn: {
    marginTop: Spacing.sm,
  },
});
