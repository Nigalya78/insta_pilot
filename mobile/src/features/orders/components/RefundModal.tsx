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
import { X, RotateCcw } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { createZodResolver } from "../../../utils/zod-resolver";
import { refundFormSchema, RefundFormValues } from "../schemas";
import { useRecordRefund } from "../hooks/use-orders";

interface RefundModalProps {
  visible: boolean;
  onClose: () => void;
  workspaceSlug: string;
  orderId: string;
  paymentId: string | null;
  maxRefundAmount: string;
}

export function RefundModal({
  visible,
  onClose,
  workspaceSlug,
  orderId,
  paymentId,
  maxRefundAmount,
}: RefundModalProps) {
  const refundMutation = useRecordRefund(workspaceSlug, orderId);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RefundFormValues>({
    resolver: createZodResolver(refundFormSchema),
    defaultValues: {
      amount: maxRefundAmount || "",
      reason: "",
      refundReference: "",
    },
  });

  useEffect(() => {
    if (visible) {
      reset({
        amount: maxRefundAmount || "",
        reason: "",
        refundReference: "",
      });
    }
  }, [visible, maxRefundAmount, reset]);

  if (!paymentId) return null;

  const onSubmit = (values: RefundFormValues) => {
    Alert.alert(
      "Confirm Refund",
      `Record a refund of ₹${values.amount}? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm Refund",
          style: "destructive",
          onPress: async () => {
            try {
              await refundMutation.mutateAsync({
                paymentId,
                amount: values.amount.trim(),
                reason: values.reason.trim(),
                refundReference: values.refundReference?.trim() || null,
              });
              Alert.alert("Refund Recorded", "Refund has been recorded.");
              onClose();
            } catch (err) {
              Alert.alert(
                "Refund Failed",
                err instanceof Error ? err.message : "Could not record refund."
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
              <RotateCcw size={18} color={Colors.rose[600]} />
              <Text style={styles.title}>Process Refund</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.slate[600]} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.maxText}>
              Payment Amount: ₹{parseFloat(maxRefundAmount || "0").toLocaleString("en-IN")}
            </Text>

            <Text style={styles.label}>Refund Amount (₹) *</Text>
            <Controller
              control={control}
              name="amount"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 250.00"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.amount && (
              <Text style={styles.errorText}>{errors.amount.message}</Text>
            )}

            <Text style={styles.label}>Refund Reason *</Text>
            <Controller
              control={control}
              name="reason"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="e.g. Customer returned item / order cancelled"
                  placeholderTextColor={Colors.slate[400]}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              )}
            />
            {errors.reason && (
              <Text style={styles.errorText}>{errors.reason.message}</Text>
            )}

            <Text style={styles.label}>Refund Reference (Optional)</Text>
            <Controller
              control={control}
              name="refundReference"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value || ""}
                  onChangeText={onChange}
                  placeholder="e.g. Bank / UPI refund ID"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />

            <PrimaryButton
              title="Submit Refund"
              onPress={handleSubmit(onSubmit)}
              loading={refundMutation.isPending}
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
    maxHeight: "85%",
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
  titleRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  title: { ...Typography.h3, color: Colors.slate[900] },
  closeBtn: { padding: Spacing.xs },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  maxText: {
    ...Typography.bodyBold,
    color: Colors.slate[700],
    marginBottom: Spacing.md,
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
    backgroundColor: Colors.card,
    paddingHorizontal: Spacing.md,
    ...Typography.body,
    color: Colors.slate[900],
  },
  textArea: {
    height: 76,
    paddingTop: Spacing.sm,
    textAlignVertical: "top",
  },
  errorText: {
    ...Typography.caption,
    color: Colors.rose[600],
    marginTop: 4,
  },
  submitBtn: { marginTop: Spacing.lg },
});
