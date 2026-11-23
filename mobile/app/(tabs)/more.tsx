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
import {
  Boxes,
  Users,
  Settings as SettingsIcon,
  RefreshCw,
  LogOut,
  ChevronRight,
  Shield,
  Store,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { useAuthStore } from "../../src/stores/auth-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";

export default function MoreScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out of InstaPilot?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log Out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/(auth)/login" as any);
        },
      },
    ]);
  };

  const MENU_ITEMS = [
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
    {
      id: "workspace",
      title: "Switch Workspace",
      subtitle: `Current: ${activeWorkspace?.name || "None selected"}`,
      icon: <Store size={20} color={Colors.indigo[600]} />,
      onPress: () => router.push("/(onboarding)/select-workspace" as any),
    },
    {
      id: "settings",
      title: "Settings & AI Preferences",
      subtitle: "Language, notification, and AI controls",
      icon: <SettingsIcon size={20} color={Colors.slate[600]} />,
      onPress: () => router.push("/settings" as any),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader title="Account & Tools" showWorkspaceBadge />

      <ScrollView contentContainerStyle={styles.content}>
        {/* User Card */}
        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
            </Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{user?.name || "Seller"}</Text>
            <Text style={styles.userEmail}>{user?.email || "seller@example.com"}</Text>
          </View>
          <View style={styles.badge}>
            <Shield size={12} color={Colors.primary[700]} />
            <Text style={styles.badgeText}>Verified</Text>
          </View>
        </View>

        {/* Workspace Quick View */}
        {activeWorkspace && (
          <View style={styles.workspaceCard}>
            <View style={styles.workspaceHeader}>
              <Store size={18} color={Colors.primary[600]} />
              <Text style={styles.workspaceLabel}>ACTIVE STORE</Text>
            </View>
            <Text style={styles.workspaceName}>{activeWorkspace.name}</Text>
            <Text style={styles.workspaceRole}>Role: {activeWorkspace.role}</Text>
          </View>
        )}

        {/* Menu Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>BUSINESS MANAGEMENT</Text>
          <View style={styles.menuContainer}>
            {MENU_ITEMS.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={item.onPress}
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && styles.menuItemPressed,
                  idx !== MENU_ITEMS.length - 1 && styles.menuItemBorder,
                ]}
              >
                <View style={styles.menuIconBox}>{item.icon}</View>
                <View style={styles.menuTextBox}>
                  <Text style={styles.menuItemTitle}>{item.title}</Text>
                  <Text style={styles.menuItemSubtitle}>{item.subtitle}</Text>
                </View>
                <ChevronRight size={18} color={Colors.slate[400]} />
              </Pressable>
            ))}
          </View>
        </View>

        {/* Logout Section */}
        <View style={styles.section}>
          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && styles.logoutButtonPressed,
            ]}
          >
            <LogOut size={18} color={Colors.rose[600]} />
            <Text style={styles.logoutText}>Log Out from InstaPilot</Text>
          </Pressable>
        </View>

        {/* App Info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>InstaPilot Mobile v1.0.0 (Expo SDK 52)</Text>
          <Text style={styles.footerSub}>Connected to Next.js Multi-Tenant Backend</Text>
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
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: {
    ...Typography.subheading,
    color: Colors.primary[800],
    fontWeight: "700",
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  userEmail: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[50],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  badgeText: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "600",
  },
  workspaceCard: {
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary[200],
    marginBottom: Spacing.lg,
  },
  workspaceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  workspaceLabel: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  workspaceName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  workspaceRole: {
    ...Typography.micro,
    color: Colors.slate[600],
    marginTop: 2,
  },
  section: {
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  menuContainer: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    backgroundColor: Colors.card,
  },
  menuItemPressed: {
    backgroundColor: Colors.slate[50],
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuIconBox: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  menuTextBox: {
    flex: 1,
  },
  menuItemTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  menuItemSubtitle: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: Colors.rose[50],
    borderWidth: 1,
    borderColor: Colors.rose[200],
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  logoutButtonPressed: {
    backgroundColor: Colors.rose[100],
  },
  logoutText: {
    ...Typography.bodyBold,
    color: Colors.rose[700],
  },
  footer: {
    alignItems: "center",
    marginTop: Spacing.md,
  },
  footerText: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  footerSub: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
});

