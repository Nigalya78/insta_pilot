import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Sun,
  Moon,
  Smartphone,
  Globe,
  Bell,
  Building2,
  User,
  Link2,
  CreditCard,
  ShieldCheck,
  Info,
  LogOut,
  ChevronRight,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import {
  ThemeMode,
  usePreferencesStore,
} from "../../src/stores/preferences-store";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useT } from "../../src/i18n/translations";

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  icon: (color: string) => React.ReactNode;
}> = [
  { mode: "light", label: "Light", icon: (c) => <Sun size={16} color={c} /> },
  { mode: "dark", label: "Dark", icon: (c) => <Moon size={16} color={c} /> },
  { mode: "system", label: "System", icon: (c) => <Smartphone size={16} color={c} /> },
];

export default function AppPreferencesScreen() {
  const theme = useThemeColors();
  const t = useT();
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
  const appLanguage = usePreferencesStore((s) => s.appLanguage);
  const logout = useAuthStore((s) => s.logout);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);
  const queryClient = useQueryClient();

  const appVersion = Constants.expoConfig?.version || "1.0.0";

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out of InstaPilot?", [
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

  const SETTINGS_LINKS = [
    {
      id: "profile",
      title: t("settings.profile"),
      subtitle: "Manage name, password, and active sessions",
      icon: <User size={18} color={theme.primary} />,
      route: "/settings/profile",
    },
    {
      id: "workspace",
      title: t("settings.workspace"),
      subtitle: "Business profile, currency, timezone & switching",
      icon: <Building2 size={18} color={Colors.indigo[600]} />,
      route: "/settings/workspace",
    },
    {
      id: "notifications",
      title: t("settings.notifications"),
      subtitle: "Push & in-app alert categories",
      icon: <Bell size={18} color={Colors.amber[600]} />,
      route: "/settings/notifications",
    },
    {
      id: "language",
      title: t("settings.language"),
      subtitle: `App UI (${appLanguage.toUpperCase()}) & Business AI language`,
      icon: <Globe size={18} color={Colors.emerald[600]} />,
      route: "/settings/language",
    },
    {
      id: "connected",
      title: "Instagram & Connected APIs",
      subtitle: "Instagram, Meta webhooks & shipping status",
      icon: <Link2 size={18} color={Colors.primary[600]} />,
      route: "/settings/connected-accounts",
    },
    {
      id: "billing",
      title: "Subscription & AI Quota",
      subtitle: "Current plan, monthly AI reply allowance & usage",
      icon: <CreditCard size={18} color={Colors.indigo[600]} />,
      route: "/settings/billing",
    },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title={t("settings.title")} showBack />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Theme Selector */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          {t("settings.theme").toUpperCase()}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((opt) => {
              const active = themeMode === opt.mode;
              const fg = active ? "#ffffff" : theme.textMuted;
              return (
                <Pressable
                  key={opt.mode}
                  onPress={() => setThemeMode(opt.mode)}
                  style={[
                    styles.themeOption,
                    {
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  {opt.icon(fg)}
                  <Text style={[styles.themeOptionText, { color: fg }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Settings Links */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          CONFIGURATION
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
          ]}
        >
          {SETTINGS_LINKS.map((item, idx) => (
            <Pressable
              key={item.id}
              onPress={() => router.push(item.route as any)}
              style={({ pressed }) => [
                styles.linkRow,
                idx < SETTINGS_LINKS.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: theme.surface }]}>
                {item.icon}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.linkTitle, { color: theme.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.linkSub, { color: theme.textMuted }]}>
                  {item.subtitle}
                </Text>
              </View>
              <ChevronRight size={18} color={theme.textMuted} />
            </Pressable>
          ))}
        </View>

        {/* Privacy & About */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          ABOUT & PRIVACY
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.infoRow}>
            <ShieldCheck size={18} color={Colors.emerald[600]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: theme.text }]}>
                Privacy & Security
              </Text>
              <Text style={[styles.linkSub, { color: theme.textMuted }]}>
                Auth tokens are encrypted in Expo SecureStore. Workspace data is strictly tenant-isolated.
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.infoRow}>
            <Info size={18} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: theme.text }]}>
                About InstaPilot
              </Text>
              <Text style={[styles.linkSub, { color: theme.textMuted }]}>
                AI-powered conversational commerce for Instagram sellers • Version {appVersion}
              </Text>
            </View>
          </View>
        </View>

        {/* Logout */}
        <Pressable
          onPress={handleLogout}
          style={[
            styles.logoutBtn,
            { backgroundColor: theme.card, borderColor: Colors.rose[200] },
          ]}
        >
          <LogOut size={18} color={Colors.rose[600]} />
          <Text style={styles.logoutText}>{t("more.logout")}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 36 },
  sectionLabel: {
    ...Typography.micro,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    overflow: "hidden",
  },
  themeRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  themeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  themeOptionText: {
    ...Typography.captionBold,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    gap: Spacing.md,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  linkTitle: {
    ...Typography.bodyBold,
  },
  linkSub: {
    ...Typography.caption,
    marginTop: 2,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    paddingVertical: 4,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xl,
    paddingVertical: 14,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
  },
  logoutText: {
    ...Typography.bodyBold,
    color: Colors.rose[600],
  },
});
