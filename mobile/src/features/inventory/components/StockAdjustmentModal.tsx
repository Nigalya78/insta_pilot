import React, { useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useForm, Controller } from "react-hook-form";
import { createZodResolver } from "../../../utils/zod-resolver";
import { X, SlidersHorizontal } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { InventoryListItem, StockAdjustmentType } from "../types";
import {
  stockAdjustmentFormSchema,
  StockAdjustmentFormValues,
} from "../schemas";
import { useAdjustStockMutation } from "../hooks/use-inventory";

const ADJUSTMENT_TYPES: Array<{ id: StockAdjustmentType; label: string }> = [
  { id: "ADD", label: "+ Add" },
  { id: "REMOVE", label: "- Remove" },
  { id: "CORRECTION", label: "Set Exact" },
  { id: "DAMAGED", label: "Damaged" },
  { id: "RETURN", label: "Return" },
];

interface StockAdjustmentModalProps {
  visible: boolean;
  onClose: () => void;
  workspaceSlug: string;
  item: InventoryListItem | null;
}

export function StockAdjustmentModal({
  visible,
  onClose,
  workspaceSlug,
  item,
}: StockAdjustmentModalProps) {
  const adjustMutation = useAdjustStockMutation(workspaceSlug);

  const {
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<StockAdjustmentFormValues>({
    resolver: createZodResolver(stockAdjustmentFormSchema),
    defaultValues: {
      adjustmentType: "ADD",
      quantity: "",
      reason: "",
    },
  });

  useEffect(() => {
    if (visible) {
      reset({
        adjustmentType: "ADD",
        quantity: "",
        reason: "",
      });
    }
  }, [visible, item?.id, reset]);

  if (!item) return null;

  const selectedType = watch("adjustmentType");
  const qtyStr = watch("quantity");
  const qtyNum = parseInt(qtyStr || "0", 10);

  const computeProjectedPhysical = (): number => {
    if (isNaN(qtyNum) || qtyNum < 0) return item.physicalQuantity;
    switch (selectedType) {
      case "ADD":
      case "RETURN":
        return item.physicalQuantity + qtyNum;
      case "REMOVE":
      case "DAMAGED":
        return Math.max(0, item.physicalQuantity - qtyNum);
      case "CORRECTION":
        return qtyNum;
      default:
        return item.physicalQuantity;
    }
  };

  const projectedPhysical = computeProjectedPhysical();
  const projectedAvailable = Math.max(0, projectedPhysical - item.reservedQuantity);

  const onSubmit = (values: StockAdjustmentFormValues) => {
    const qty = parseInt(values.quantity, 10);
    if (
      (values.adjustmentType === "REMOVE" || values.adjustmentType === "DAMAGED") &&
      qty > item.availableQuantity
    ) {
      Alert.alert(
        "Exceeds Available Stock",
        `Cannot remove ${qty} units when only ${item.availableQuantity} units are available (${item.reservedQuantity} reserved).`
      );
      return;
    }
    if (values.adjustmentType === "CORRECTION" && qty < item.reservedQuantity) {
      Alert.alert(
        "Reserved Stock Conflict",
        `Physical stock cannot be set below reserved stock (${item.reservedQuantity}).`
      );
      return;
    }

    Alert.alert(
      "Confirm Stock Adjustment",
      `Apply ${values.adjustmentType} (${qty} units) to ${item.productName}${
        item.variantName ? ` - ${item.variantName}` : ""
      }?\n\nPhysical: ${item.physicalQuantity} → ${projectedPhysical}\nAvailable: ${item.availableQuantity} → ${projectedAvailable}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            try {
              await adjustMutation.mutateAsync({
                inventoryId: item.id,
                adjustmentType: values.adjustmentType,
                quantity: qty,
                reason: values.reason.trim(),
              });
              Alert.alert("Stock Updated", "Inventory ledger updated successfully.");
              onClose();
            } catch (err) {
              Alert.alert(
                "Adjustment Failed",
                err instanceof Error ? err.message : "Could not adjust stock."
              );
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <SlidersHorizontal size={18} color={Colors.primary[600]} />
              <Text style={styles.title}>Adjust Stock</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.slate[600]} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {/* Selected Variant Summary */}
            <View style={styles.summaryCard}>
              <Text style={styles.productName}>{item.productName}</Text>
              <Text style={styles.skuText}>
                {item.variantName ? `${item.variantName} · ` : ""}SKU: {item.sku}
              </Text>
              <View style={styles.stockRow}>
                <View style={styles.stockCol}>
                  <Text style={styles.stockLabel}>Physical</Text>
                  <Text style={styles.stockVal}>{item.physicalQuantity}</Text>
                </View>
                <View style={styles.stockCol}>
                  <Text style={styles.stockLabel}>Reserved</Text>
                  <Text style={styles.stockVal}>{item.reservedQuantity}</Text>
                </View>
                <View style={styles.stockCol}>
                  <Text style={styles.stockLabel}>Available</Text>
                  <Text style={[styles.stockVal, { color: Colors.primary[700] }]}>
                    {item.availableQuantity}
                  </Text>
                </View>
              </View>
            </View>

            {/* Adjustment Type */}
            <Text style={styles.fieldLabel}>Adjustment Type</Text>
            <Controller
              control={control}
              name="adjustmentType"
              render={({ field: { value, onChange } }) => (
                <View style={styles.typeGrid}>
                  {ADJUSTMENT_TYPES.map((t) => {
                    const active = value === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => onChange(t.id)}
                        style={[styles.typeChip, active && styles.typeChipActive]}
                      >
                        <Text
                          style={[
                            styles.typeChipText,
                            active && styles.typeChipTextActive,
                          ]}
                        >
                          {t.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            />

            {/* Quantity */}
            <Text style={styles.fieldLabel}>
              {selectedType === "CORRECTION" ? "New Physical Quantity" : "Quantity"}
            </Text>
            <Controller
              control={control}
              name="quantity"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="number-pad"
                  placeholder="Enter whole number (e.g. 10)"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.quantity && (
              <Text style={styles.errorText}>{errors.quantity.message}</Text>
            )}

            {/* Reason */}
            <Text style={styles.fieldLabel}>Reason (Required for Audit Ledger)</Text>
            <Controller
              control={control}
              name="reason"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="e.g. New supplier batch received / cycle count"
                  placeholderTextColor={Colors.slate[400]}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              )}
            />
            {errors.reason && (
              <Text style={styles.errorText}>{errors.reason.message}</Text>
            )}

            {/* Projected Preview */}
            <View style={styles.previewBox}>
              <Text style={styles.previewText}>
                Projected after adjustment: Physical{" "}
                <Text style={styles.previewBold}>{projectedPhysical}</Text> · Available{" "}
                <Text style={styles.previewBold}>{projectedAvailable}</Text>
              </Text>
            </View>

            <PrimaryButton
              title="Submit Stock Adjustment"
              onPress={handleSubmit(onSubmit)}
              loading={adjustMutation.isPending}
              style={styles.submitBtn}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    maxHeight: "88%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.card,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  title: {
    ...Typography.h3,
    color: Colors.slate[900],
  },
  closeBtn: {
    padding: Spacing.xs,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  summaryCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  productName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  skuText: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
    marginBottom: Spacing.sm,
  },
  stockRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
    paddingTop: Spacing.sm,
  },
  stockCol: {
    flex: 1,
  },
  stockLabel: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  stockVal: {
    ...Typography.bodyBold,
    color: Colors.slate[800],
    marginTop: 2,
  },
  fieldLabel: {
    ...Typography.captionBold,
    color: Colors.slate[700],
    marginBottom: Spacing.xs,
    marginTop: Spacing.sm,
  },
  typeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  typeChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeChipActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  typeChipText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  typeChipTextActive: {
    color: Colors.primary[700],
  },
  input: {
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    paddingHorizontal: Spacing.md,
    ...Typography.body,
    color: Colors.slate[900],
  },
  textArea: {
    height: 80,
    paddingTop: Spacing.sm,
    textAlignVertical: "top",
  },
  errorText: {
    ...Typography.caption,
    color: Colors.rose[600],
    marginTop: 4,
  },
  previewBox: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  previewText: {
    ...Typography.caption,
    color: Colors.primary[800],
  },
  previewBold: {
    fontWeight: "700",
  },
  submitBtn: {
    marginTop: Spacing.lg,
  },
});
