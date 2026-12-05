import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Store, Shield, ArrowRightLeft, Save } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import {
  useBusinessProfile,
  useUpdateBusinessProfile,
} from "../../src/features/settings/hooks/use-settings";
import { canManageCatalogue } from "../../src/utils/rbac";

export default function WorkspaceSettingsScreen() {
  const theme = useThemeColors();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canEdit = canManageCatalogue(activeWorkspace?.role);

  const { data, isLoading, isError, refetch } = useBusinessProfile();
  const updateMutation = useUpdateBusinessProfile();

  const [businessName, setBusinessName] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [pincode, setPincode] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [timezone, setTimezone] = useState("Asia/Kolkata");

  useEffect(() => {
    const p = data?.profile;
    if (p) {
      setBusinessName(p.businessName || "");
      setBusinessEmail(p.businessEmail || "");
      setBusinessPhone(p.businessPhone || "");
      setAddress(p.address || "");
      setCity(p.city || "");
      setStateVal(p.state || "");
      setPincode(p.pincode || "");
      setCurrency(p.currency || "INR");
      setTimezone(p.timezone || "Asia/Kolkata");
    }
  }, [data]);

  const handleSave = async () => {
    if (!canEdit) return;
    if (!businessName.trim()) {
      Alert.alert("Validation", "Business name is required.");
      return;
    }

    try {
      await updateMutation.mutateAsync({
        businessName: businessName.trim(),
        businessEmail: businessEmail.trim() || null,
        businessPhone: businessPhone.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        state: stateVal.trim() || null,
        pincode: pincode.trim() || null,
        currency: currency.trim() || "INR",
        timezone: timezone.trim() || "Asia/Kolkata",
      });
      Alert.alert("Saved", "Workspace business profile updated.");
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update business profile."
      );
    }
  };

  if (isLoading) {
    return <LoadingState message="Loading workspace settings..." />;
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Workspace Settings" showBack />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Active Workspace Summary */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}>
              <Store size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.wsName, { color: theme.text }]}>
                {activeWorkspace?.name || "Workspace"}
              </Text>
              <Text style={[styles.wsMeta, { color: theme.textMuted }]}>
                /{activeWorkspace?.slug} • {activeWorkspace?.category}
              </Text>
            </View>
            <View style={[styles.roleBadge, { backgroundColor: theme.surface }]}>
              <Shield size={12} color={theme.primary} />
              <Text style={[styles.roleText, { color: theme.text }]}>
                {activeWorkspace?.role || "MEMBER"}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => router.push("/(onboarding)/select-workspace" as any)}
            style={[styles.switchBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowRightLeft size={16} color={theme.primary} />
            <Text style={[styles.switchBtnText, { color: theme.primary }]}>
              Switch Active Workspace
            </Text>
          </Pressable>
        </View>

        {isError ? (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.wsMeta, { color: Colors.rose[600] }]}>
              Failed to load business profile.
            </Text>
            <Pressable onPress={() => refetch()} style={{ marginTop: 8 }}>
              <Text style={{ color: theme.primary, fontWeight: "600" }}>Tap to retry</Text>
            </Pressable>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Business Profile
            </Text>
            {!canEdit && (
              <Text style={[styles.readOnlyNote, { color: Colors.amber[600] }]}>
                Read-only: Only OWNER or ADMIN members can edit workspace settings.
              </Text>
            )}

            <Text style={[styles.label, { color: theme.textMuted }]}>Business Name</Text>
            <TextInput
              value={businessName}
              onChangeText={setBusinessName}
              editable={canEdit}
              placeholder="Business name"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
              ]}
            />

            <Text style={[styles.label, { color: theme.textMuted }]}>Contact Email</Text>
            <TextInput
              value={businessEmail}
              onChangeText={setBusinessEmail}
              editable={canEdit}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="support@store.com"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
              ]}
            />

            <Text style={[styles.label, { color: theme.textMuted }]}>Contact Phone</Text>
            <TextInput
              value={businessPhone}
              onChangeText={setBusinessPhone}
              editable={canEdit}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
              ]}
            />

            <Text style={[styles.label, { color: theme.textMuted }]}>Business Address</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              editable={canEdit}
              placeholder="Street address"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
              ]}
            />

            <View style={styles.rowTwo}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textMuted }]}>City</Text>
                <TextInput
                  value={city}
                  onChangeText={setCity}
                  editable={canEdit}
                  style={[
                    styles.input,
                    { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textMuted }]}>State</Text>
                <TextInput
                  value={stateVal}
                  onChangeText={setStateVal}
                  editable={canEdit}
                  style={[
                    styles.input,
                    { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
                  ]}
                />
              </View>
            </View>

            <View style={styles.rowTwo}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Pincode</Text>
                <TextInput
                  value={pincode}
                  onChangeText={setPincode}
                  editable={canEdit}
                  style={[
                    styles.input,
                    { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Currency</Text>
                <TextInput
                  value={currency}
                  onChangeText={setCurrency}
                  editable={canEdit}
                  autoCapitalize="characters"
                  style={[
                    styles.input,
                    { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
                  ]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: theme.textMuted }]}>Timezone</Text>
            <TextInput
              value={timezone}
              onChangeText={setTimezone}
              editable={canEdit}
              style={[
                styles.input,
                { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
              ]}
            />

            {canEdit && (
              <Pressable
                onPress={handleSave}
                disabled={updateMutation.isPending}
                style={[styles.saveBtn, { backgroundColor: theme.primary }]}
              >
                {updateMutation.isPending ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <>
                    <Save size={16} color="#ffffff" />
                    <Text style={styles.saveBtnText}>Save Business Settings</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: 36 },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  wsName: { ...Typography.h3 },
  wsMeta: { ...Typography.caption, marginTop: 2 },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  roleText: { ...Typography.micro, fontWeight: "700" },
  switchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: Spacing.md,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  switchBtnText: { ...Typography.bodyBold },
  sectionTitle: { ...Typography.h3, marginBottom: Spacing.sm },
  readOnlyNote: { ...Typography.caption, marginBottom: Spacing.md },
  label: { ...Typography.captionBold, marginTop: Spacing.md, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    ...Typography.body,
  },
  rowTwo: { flexDirection: "row", gap: Spacing.md },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: Spacing.xl,
    paddingVertical: 13,
    borderRadius: BorderRadius.md,
  },
  saveBtnText: { ...Typography.bodyBold, color: "#ffffff" },
});
