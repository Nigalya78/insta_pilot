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
  Switch,
} from "react-native";
import { useForm, Controller } from "react-hook-form";
import { X, MapPin } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../../theme";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { createZodResolver } from "../../../utils/zod-resolver";
import {
  customerAddressFormSchema,
  CustomerAddressFormValues,
} from "../schemas";
import { useAddCustomerAddress } from "../hooks/use-customers";

interface AddAddressModalProps {
  visible: boolean;
  onClose: () => void;
  workspaceSlug: string;
  customerId: string;
  defaultName?: string;
  defaultPhone?: string | null;
}

export function AddAddressModal({
  visible,
  onClose,
  workspaceSlug,
  customerId,
  defaultName = "",
  defaultPhone = "",
}: AddAddressModalProps) {
  const addMutation = useAddCustomerAddress(workspaceSlug, customerId);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerAddressFormValues>({
    resolver: createZodResolver(customerAddressFormSchema),
    defaultValues: {
      label: "Home",
      fullName: defaultName,
      phone: defaultPhone || "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      pincode: "",
      country: "IN",
      isDefault: false,
    },
  });

  useEffect(() => {
    if (visible) {
      reset({
        label: "Home",
        fullName: defaultName,
        phone: defaultPhone || "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        pincode: "",
        country: "IN",
        isDefault: false,
      });
    }
  }, [visible, defaultName, defaultPhone, reset]);

  const onSubmit = async (values: CustomerAddressFormValues) => {
    try {
      await addMutation.mutateAsync({
        label: values.label?.trim() || null,
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        addressLine1: values.addressLine1.trim(),
        addressLine2: values.addressLine2?.trim() || null,
        city: values.city.trim(),
        state: values.state.trim(),
        pincode: values.pincode.trim(),
        country: values.country.trim() || "IN",
        isDefault: values.isDefault,
      });
      Alert.alert("Address Saved", "Customer address added to address book.");
      onClose();
    } catch (err) {
      Alert.alert(
        "Failed to Save Address",
        err instanceof Error ? err.message : "Could not save address."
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
              <MapPin size={18} color={Colors.primary[600]} />
              <Text style={styles.title}>Add Delivery Address</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.slate[600]} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.label}>Recipient Name *</Text>
            <Controller
              control={control}
              name="fullName"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="Full Name"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.fullName && (
              <Text style={styles.errorText}>{errors.fullName.message}</Text>
            )}

            <Text style={styles.label}>Phone Number *</Text>
            <Controller
              control={control}
              name="phone"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  keyboardType="phone-pad"
                  placeholder="+91 98765 43210"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.phone && (
              <Text style={styles.errorText}>{errors.phone.message}</Text>
            )}

            <Text style={styles.label}>Address Line 1 *</Text>
            <Controller
              control={control}
              name="addressLine1"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="House / Flat / Street"
                  placeholderTextColor={Colors.slate[400]}
                  style={styles.input}
                />
              )}
            />
            {errors.addressLine1 && (
              <Text style={styles.errorText}>{errors.addressLine1.message}</Text>
            )}

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>City *</Text>
                <Controller
                  control={control}
                  name="city"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="City"
                      placeholderTextColor={Colors.slate[400]}
                      style={styles.input}
                    />
                  )}
                />
                {errors.city && (
                  <Text style={styles.errorText}>{errors.city.message}</Text>
                )}
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>State *</Text>
                <Controller
                  control={control}
                  name="state"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="State"
                      placeholderTextColor={Colors.slate[400]}
                      style={styles.input}
                    />
                  )}
                />
                {errors.state && (
                  <Text style={styles.errorText}>{errors.state.message}</Text>
                )}
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>Pincode *</Text>
                <Controller
                  control={control}
                  name="pincode"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      keyboardType="number-pad"
                      placeholder="400001"
                      placeholderTextColor={Colors.slate[400]}
                      style={styles.input}
                    />
                  )}
                />
                {errors.pincode && (
                  <Text style={styles.errorText}>{errors.pincode.message}</Text>
                )}
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Label</Text>
                <Controller
                  control={control}
                  name="label"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value || ""}
                      onChangeText={onChange}
                      placeholder="Home / Work"
                      placeholderTextColor={Colors.slate[400]}
                      style={styles.input}
                    />
                  )}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Set as default address</Text>
              <Controller
                control={control}
                name="isDefault"
                render={({ field: { value, onChange } }) => (
                  <Switch
                    value={value}
                    onValueChange={onChange}
                    trackColor={{ false: Colors.slate[200], true: Colors.primary[600] }}
                  />
                )}
              />
            </View>

            <PrimaryButton
              title="Save Address"
              onPress={handleSubmit(onSubmit)}
              loading={addMutation.isPending}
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
    maxHeight: "90%",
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
  errorText: { ...Typography.caption, color: Colors.rose[600], marginTop: 3 },
  twoCol: { flexDirection: "row", gap: Spacing.sm },
  col: { flex: 1 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.md,
  },
  switchLabel: { ...Typography.bodyBold, color: Colors.slate[700] },
  submitBtn: { marginTop: Spacing.lg },
});
