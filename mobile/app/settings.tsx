import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  Pressable,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ArrowLeft,
  Globe,
  Bell,
  Smartphone,
  CheckCircle,
  Building,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { useAuthStore } from "../src/stores/auth-store";

export default function SettingsScreen() {
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const user = useAuthStore((s) => s.user);

  // Preference states
  const [notifyOrders, setNotifyOrders] = useState(true);
  const [notifyLowStock, setNotifyLowStock] = useState(true);
  const [notifyTakeovers, setNotifyTakeovers] = useState(true);
  const [appLanguage, setAppLanguage] = useState("English (en)");

  const handleSave = () => {
    Alert.alert("Preferences Saved", "Your mobile notification and display preferences have been updated.");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Settings & Preferences</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Workspace Info */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Building size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Current Workspace</Text>
          </View>
          <Text style={styles.boldText}>{activeWorkspace?.name || "No workspace"}</Text>
          <Text style={styles.subText}>Slug: {activeWorkspace?.slug}</Text>
          <Text style={styles.subText}>Your Role: {activeWorkspace?.role}</Text>
        </View>

        {/* Notifications Section */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Bell size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Push Notifications</Text>
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>New Orders & Checkout</Text>
              <Text style={styles.toggleSub}>
                Instant alerts when a customer places or confirms an order
              </Text>
            </View>
            <Switch
              value={notifyOrders}
              onValueChange={setNotifyOrders}
              trackColor={{ false: Colors.slate[200], true: Colors.primary[600] }}
            />
          </View>

          <View style={[styles.toggleRow, styles.toggleRowBorder]}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Low Stock & Out-of-Stock</Text>
              <Text style={styles.toggleSub}>
                Get notified when product inventory drops below threshold
              </Text>
            </View>
            <Switch
              value={notifyLowStock}
              onValueChange={setNotifyLowStock}
              trackColor={{ false: Colors.slate[200], true: Colors.primary[600] }}
            />
          </View>

          <View style={[styles.toggleRow, styles.toggleRowBorder]}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Human Takeover Requests</Text>
              <Text style={styles.toggleSub}>
                Alert when customer asks for human agent or AI detects low confidence
              </Text>
            </View>
            <Switch
              value={notifyTakeovers}
              onValueChange={setNotifyTakeovers}
              trackColor={{ false: Colors.slate[200], true: Colors.primary[600] }}
            />
          </View>
        </View>

        {/* Language & Regional */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Globe size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Language & Multilingual AI</Text>
          </View>
          <View style={styles.prefRow}>
            <Text style={styles.prefLabel}>App Interface</Text>
            <Text style={styles.prefValue}>{appLanguage}</Text>
          </View>
          <View style={styles.prefRow}>
            <Text style={styles.prefLabel}>AI Customer Languages</Text>
            <Text style={styles.prefValue}>22 Indian Scheduled Languages</Text>
          </View>
          <Text style={styles.hintText}>
            InstaPilot automatically detects and responds in Hindi, Tamil, Telugu, Marathi, Bengali, and 17 other Indian languages without requiring configuration.
          </Text>
        </View>

        {/* Device & Client Info */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Smartphone size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Device & Application</Text>
          </View>
          <View style={styles.prefRow}>
            <Text style={styles.prefLabel}>Client Engine</Text>
            <Text style={styles.prefValue}>Expo SDK 52 / React Native 0.76</Text>
          </View>
          <View style={styles.prefRow}>
            <Text style={styles.prefLabel}>Target Platform</Text>
            <Text style={styles.prefValue}>Android-First (iOS Ready)</Text>
          </View>
          <View style={styles.prefRow}>
            <Text style={styles.prefLabel}>Authentication Vault</Text>
            <Text style={styles.prefValue}>Expo SecureStore (Hardware Encrypted)</Text>
          </View>
        </View>

        {/* Save Button */}
        <Pressable onPress={handleSave} style={styles.saveBtn}>
          <CheckCircle size={18} color="#ffffff" />
          <Text style={styles.saveBtnText}>Save Preferences</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    padding: Spacing.xs,
    marginRight: Spacing.xs,
  },
  headerTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: Spacing.sm,
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  boldText: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  subText: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  toggleRowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  toggleTextCol: {
    flex: 1,
    paddingRight: Spacing.md,
  },
  toggleTitle: {
    ...Typography.bodyBold,
    fontSize: 14,
    color: Colors.slate[800],
  },
  toggleSub: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  prefRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  prefLabel: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  prefValue: {
    ...Typography.micro,
    fontWeight: "600",
    color: Colors.slate[800],
  },
  hintText: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontStyle: "italic",
    marginTop: Spacing.xs,
    lineHeight: 16,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary[600],
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.sm,
  },
  saveBtnText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
});

