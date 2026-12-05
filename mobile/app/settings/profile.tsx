import React, { useState } from "react";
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
import { useQueryClient } from "@tanstack/react-query";
import { Lock, LogOut, Save, Eye, EyeOff } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { settingsApi } from "../../src/features/settings/services/settings-api";

export default function ProfileSettingsScreen() {
  const theme = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const workspaces = useAuthStore((s) => s.workspaces);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);
  const queryClient = useQueryClient();

  const [name, setName] = useState(user?.name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async () => {
    if (!name.trim() || name.trim().length < 2) {
      Alert.alert("Validation", "Name must be at least 2 characters.");
      return;
    }
    if (newPassword && !currentPassword) {
      Alert.alert("Validation", "Enter your current password to change it.");
      return;
    }
    if (newPassword && newPassword.length < 8) {
      Alert.alert("Validation", "New password must be at least 8 characters.");
      return;
    }

    setSaving(true);
    try {
      const res = await settingsApi.updateUserProfile({
        name: name.trim(),
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      updateUser(res.user);
      setCurrentPassword("");
      setNewPassword("");
      Alert.alert("Success", res.message || "Profile updated.");
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Log Out", "Log out and clear this device session?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log Out",
        style: "destructive",
        onPress: async () => {
          queryClient.clear();
          resetWorkspace();
          await logout();
          router.replace("/(auth)/login" as any);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Profile & Security" showBack />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Account Header */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.avatarRow}>
            <View style={[styles.avatar, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.avatarText, { color: theme.primary }]}>
                {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.userName, { color: theme.text }]}>
                {user?.name || "Seller"}
              </Text>
              <Text style={[styles.userEmail, { color: theme.textMuted }]}>
                {user?.email || ""}
              </Text>
              <Text style={[styles.wsCount, { color: theme.primary }]}>
                {workspaces.length} accessible workspace{workspaces.length === 1 ? "" : "s"}
              </Text>
            </View>
          </View>
        </View>

        {/* Edit Profile & Password */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Account Details
          </Text>

          <Text style={[styles.label, { color: theme.textMuted }]}>Full Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
            ]}
          />

          <Text style={[styles.label, { color: theme.textMuted }]}>Email Address</Text>
          <TextInput
            value={user?.email || ""}
            editable={false}
            style={[
              styles.input,
              {
                backgroundColor: theme.surface,
                color: theme.textMuted,
                borderColor: theme.border,
              },
            ]}
          />

          <View style={styles.pwHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Lock size={15} color={theme.primary} />
              <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 0 }]}>
                Change Password (Optional)
              </Text>
            </View>
            <Pressable onPress={() => setShowPasswords((v) => !v)} hitSlop={8}>
              {showPasswords ? (
                <EyeOff size={18} color={theme.textMuted} />
              ) : (
                <Eye size={18} color={theme.textMuted} />
              )}
            </Pressable>
          </View>

          <Text style={[styles.label, { color: theme.textMuted }]}>Current Password</Text>
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry={!showPasswords}
            placeholder="Enter current password"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
            ]}
          />

          <Text style={[styles.label, { color: theme.textMuted }]}>New Password</Text>
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry={!showPasswords}
            placeholder="Minimum 8 characters"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border },
            ]}
          />

          <Pressable
            onPress={handleSaveProfile}
            disabled={saving}
            style={[styles.saveBtn, { backgroundColor: theme.primary }]}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Save size={16} color="#ffffff" />
                <Text style={styles.saveBtnText}>Save Changes</Text>
              </>
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={handleLogout}
          style={[
            styles.logoutBtn,
            { backgroundColor: theme.card, borderColor: Colors.rose[200] },
          ]}
        >
          <LogOut size={18} color={Colors.rose[600]} />
          <Text style={styles.logoutText}>Log Out of InstaPilot</Text>
        </Pressable>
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
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { ...Typography.h1 },
  userName: { ...Typography.h3 },
  userEmail: { ...Typography.caption, marginTop: 2 },
  wsCount: { ...Typography.captionBold, marginTop: 4 },
  sectionTitle: { ...Typography.h3, marginBottom: Spacing.sm },
  label: { ...Typography.captionBold, marginTop: Spacing.md, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    ...Typography.body,
  },
  pwHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xl,
  },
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
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
  },
  logoutText: { ...Typography.bodyBold, color: Colors.rose[600] },
});
