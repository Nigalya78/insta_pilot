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
import { X, CreditCard } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { createZodResolver } from "../../../utils/zod-resolver";
import {
  manualPaymentFormSchema,
  ManualPaymentFormValues,
} from "../schemas";
import { PaymentMethod } from "../types";
import { useRecordPayment } from "../hooks/use-orders";

const PAYMENT_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: "UPI", label: "UPI" },
  { id: "CASH", label: "Cash" },
  { id: "BANK_TRANSFER", label: "Bank Transfer" },
  { id: "CARD", label: "Card" },
  { id: "COD", label: "COD" },
  { id: "OTHER", label: "Other" },
];

interface PaymentModalProps {
  visible: boolean;
  onClose: () => void;
  workspaceSlug: string;
  orderId: string;
  outstandingAmount: string;
}

export function PaymentModal({
  visible,
  onClose,
  workspaceSlug,
  orderId,
  outstandingAmount,
}: PaymentModalProps) {
  const paymentMutation = useRecordPayment(workspaceSlug, orderId);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ManualPaymentFormValues>({
    resolver: createZodResolver(manualPaymentFormSchema),
    defaultValues: {
      amount: outstandingAmount || "",
      paymentMethod: "UPI",
      transactionReference: "",
      note: "",
    },
  });

  useEffect(() => {
    if (visible) {
      reset({
        amount: outstandingAmount || "",
        paymentMethod: "UPI",
        transactionReference: "",
        note: "",
      });
    }
  }, [visible, outstandingAmount, reset]);

  const onSubmit = async (values: ManualPaymentFormValues) => {
    try {
      await paymentMutation.mutateAsync({
        amount: values.amount.trim(),
        paymentMethod: values.paymentMethod,
        transactionReference: values.transactionReference?.trim() || null,
        note: values.note?.trim() || null,
      });
      Alert.alert("Payment Recorded", "Order payment has been recorded.");
      onClose();
    } catch (err) {
      Alert.alert(
        "Payment Failed",
        err instanceof Error ? err.message : "Could not record payment."
      );
    }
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
              <CreditCard size={18} color={Colors.primary[600]} />
              <Text style={styles.title}>Record Manual Payment</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.slate[600]} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.outstandingText}>
              Outstanding Balance: ₹{parseFloat(outstandingAmount || "0").toLocaleString("en-IN")}
            </Text>

            <Text style={styles.label}>Payment Amount (₹) *</Text>
            <Controller
              control={control}
              name="amount"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 499.00"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.amount && (
              <Text style={styles.errorText}>{errors.amount.message}</Text>
            )}

            <Text style={styles.label}>Payment Method *</Text>
            <Controller
              control={control}
              name="paymentMethod"
              render={({ field: { value, onChange } }) => (
                <View style={styles.chipGrid}>
                  {PAYMENT_METHODS.map((pm) => {
                    const active = value === pm.id;
                    return (
                      <Pressable
                        key={pm.id}
                        onPress={() => onChange(pm.id)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[styles.chipText, active && styles.chipTextActive]}
                        >
                          {pm.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            />

            <Text style={styles.label}>Transaction Reference (Optional)</Text>
            <Controller
              control={control}
              name="transactionReference"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value || ""}
                  onChangeText={onChange}
                  placeholder="e.g. UPI Ref / UTR / Receipt #"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />

            <Text style={styles.label}>Notes (Optional)</Text>
            <Controller
              control={control}
              name="note"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value || ""}
                  onChangeText={onChange}
                  placeholder="Any payment notes..."
                  placeholderTextColor={Colors.slate[400]}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              )}
            />

            <PrimaryButton
              title="Record Payment"
              onPress={handleSubmit(onSubmit)}
              loading={paymentMutation.isPending}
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
  titleRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  title: { ...Typography.h3, color: Colors.slate[900] },
  closeBtn: { padding: Spacing.xs },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  outstandingText: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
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
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  chipText: { ...Typography.captionBold, color: Colors.slate[600] },
  chipTextActive: { color: Colors.primary[700] },
  submitBtn: { marginTop: Spacing.lg },
});
