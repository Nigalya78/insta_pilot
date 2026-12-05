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
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  Users,
  BarChart3,
  Bell,
  Building2,
  Link2,
  Sliders,
  LogOut,
  ChevronRight,
  Shield,
  Store,
  CreditCard,
  Instagram,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useNotificationUnreadCount } from "../../src/features/notifications/hooks/use-notifications";
import { useT } from "../../src/i18n/translations";

export default function MoreScreen() {
  const theme = useThemeColors();
  const t = useT();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);
  const queryClient = useQueryClient();
  const { unreadCount } = useNotificationUnreadCount();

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

  const BUSINESS_ITEMS = [
    {
      id: "analytics",
      title: t("analytics.title"),
      subtitle: "Revenue trends, top products & AI conversation stats",
      icon: <BarChart3 size={20} color={Colors.indigo[600]} />,
      onPress: () => router.push("/analytics" as any),
    },
    {
      id: "notifications",
      title: t("notifications.title"),
      subtitle: "Messages, orders, payments & low-stock alerts",
      badge: unreadCount > 0 ? unreadCount : undefined,
      icon: <Bell size={20} color={Colors.amber[600]} />,
      onPress: () => router.push("/notifications" as any),
    },
    {
      id: "inventory",
      title: "Inventory & Stock Levels",
      subtitle: "Track on-hand stock and low-inventory alerts",
      icon: <Boxes size={20} color={Colors.primary[600]} />,
      onPress: () => router.push("/inventory" as any),
    },
    {
      id: "customers",
      title: "Customer Directory",
      subtitle: "View customer profiles, orders, and addresses",
      icon: <Users size={20} color={Colors.emerald[600]} />,
      onPress: () => router.push("/customers" as any),
    },
  ];

  const SETTINGS_ITEMS = [
    {
      id: "workspace-settings",
      title: t("settings.workspace"),
      subtitle: "Business profile, currency & timezone",
      icon: <Building2 size={20} color={Colors.primary[600]} />,
      onPress: () => router.push("/settings/workspace" as any),
    },
    {
      id: "connected-accounts",
      title: "Instagram & Connected APIs",
      subtitle: "Meta Graph API, Instagram DMs & shipping config",
      icon: <Instagram size={20} color={Colors.rose[600]} />,
      onPress: () => router.push("/settings/connected-accounts" as any),
    },
    {
      id: "billing-subscription",
      title: "Subscription & AI Quota",
      subtitle: "Current plan, monthly AI reply usage & limits",
      icon: <CreditCard size={20} color={Colors.primary[600]} />,
      onPress: () => router.push("/settings/billing" as any),
    },
    {
      id: "preferences",
      title: t("settings.title"),
      subtitle: "Theme, app & business language, notification prefs",
      icon: <Sliders size={20} color={Colors.emerald[600]} />,
      onPress: () => router.push("/settings" as any),
    },
    {
      id: "switch-workspace",
      title: "Switch Workspace",
      subtitle: `Current: ${activeWorkspace?.name || "None selected"}`,
      icon: <Store size={20} color={Colors.indigo[600]} />,
      onPress: () => router.push("/(onboarding)/select-workspace" as any),
    },
  ];

  const renderGroup = (
    items: Array<{
      id: string;
      title: string;
      subtitle: string;
      icon: React.ReactNode;
      badge?: number;
      onPress: () => void;
    }>
  ) => (
    <View
      style={[
        styles.menuContainer,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      {items.map((item, idx) => (
        <Pressable
          key={item.id}
          onPress={item.onPress}
          style={({ pressed }) => [
            styles.menuItem,
            pressed && { opacity: 0.72 },
            idx !== items.length - 1 && {
              borderBottomWidth: 1,
              borderBottomColor: theme.border,
            },
          ]}
        >
          <View style={[styles.menuIconBox, { backgroundColor: theme.surface }]}>
            {item.icon}
          </View>
          <View style={styles.menuTextBox}>
            <Text style={[styles.menuItemTitle, { color: theme.text }]}>
              {item.title}
            </Text>
            <Text style={[styles.menuItemSubtitle, { color: theme.textMuted }]}>
              {item.subtitle}
            </Text>
          </View>
          {item.badge ? (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{item.badge}</Text>
            </View>
          ) : null}
          <ChevronRight size={18} color={theme.textMuted} />
        </Pressable>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title={t("more.title")} showWorkspaceBadge />

      <ScrollView contentContainerStyle={styles.content}>
        {/* User Card -> Profile Settings */}
        <Pressable
          onPress={() => router.push("/settings/profile" as any)}
          style={[
            styles.userCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: theme.primarySoft }]}>
            <Text style={[styles.avatarText, { color: theme.primary }]}>
              {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
            </Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={[styles.userName, { color: theme.text }]}>
              {user?.name || "Seller"}
            </Text>
            <Text style={[styles.userEmail, { color: theme.textMuted }]}>
              {user?.email || "seller@example.com"}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: theme.primarySoft }]}>
            <Shield size={12} color={theme.primary} />
            <Text style={[styles.badgeText, { color: theme.primary }]}>
              {activeWorkspace?.role || "Verified"}
            </Text>
          </View>
        </Pressable>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            {t("more.business")}
          </Text>
          {renderGroup(BUSINESS_ITEMS)}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
            {t("more.settings")}
          </Text>
          {renderGroup(SETTINGS_ITEMS)}
        </View>

        <View style={styles.section}>
          <Pressable
            onPress={handleLogout}
            style={[
              styles.logoutButton,
              { backgroundColor: theme.card, borderColor: Colors.rose[200] },
            ]}
          >
            <LogOut size={18} color={Colors.rose[600]} />
            <Text style={styles.logoutText}>{t("more.logout")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 32 },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    marginBottom: Spacing.xl,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: { ...Typography.h2 },
  userInfo: { flex: 1 },
  userName: { ...Typography.h3 },
  userEmail: { ...Typography.caption, marginTop: 2 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  badgeText: { ...Typography.micro, fontWeight: "700" },
  section: { marginBottom: Spacing.xl },
  sectionTitle: {
    ...Typography.micro,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  menuContainer: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    gap: Spacing.md,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTextBox: { flex: 1 },
  menuItemTitle: { ...Typography.bodyBold },
  menuItemSubtitle: { ...Typography.caption, marginTop: 2 },
  countBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.rose[600],
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  countBadgeText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: 14,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
  },
  logoutText: {
    ...Typography.bodyBold,
    color: Colors.rose[600],
  },
});
