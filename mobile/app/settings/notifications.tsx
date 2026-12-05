import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  Pressable,
  Alert,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bell, Smartphone, AlertCircle, Send } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import {
  NotificationPreferencesState,
  usePreferencesStore,
} from "../../src/stores/preferences-store";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import {
  getNotificationPermissionStatus,
  isRunningInExpoGo,
  requestAndRegisterPushDevice,
  sendLocalTestNotification,
} from "../../src/features/notifications/services/push-service";

export default function NotificationPreferencesScreen() {
  const theme = useThemeColors();
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);
  const prefs = usePreferencesStore((s) => s.notificationPrefs);
  const updatePrefs = usePreferencesStore((s) => s.updateNotificationPrefs);

  const [osStatus, setOsStatus] = useState<"granted" | "denied" | "undetermined">(
    "undetermined"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const inExpoGo = isRunningInExpoGo();

  const checkOsPermission = async () => {
    const status = await getNotificationPermissionStatus();
    setOsStatus(status);
  };

  useEffect(() => {
    checkOsPermission();
  }, []);

  const handleEnableDeviceNotifications = async () => {
    Alert.alert(
      "Enable Notifications",
      "InstaPilot uses notifications to alert you immediately about new Instagram DMs, incoming orders, payment updates, and low-stock warnings.",
      [
        { text: "Not Now", style: "cancel" },
        {
          text: "Continue",
          onPress: async () => {
            const res = await requestAndRegisterPushDevice(slug);
            setStatusMessage(res.message);
            await checkOsPermission();
            if (res.status === "PERMISSION_DENIED") {
              Alert.alert(
                "Permission Denied",
                "Notifications are disabled in Android/iOS settings. Open system settings to enable them.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Open Settings", onPress: () => Linking.openSettings() },
                ]
              );
            }
          },
        },
      ]
    );
  };

  const handleTestLocal = async () => {
    const ok = await sendLocalTestNotification(slug);
    if (!ok) {
      Alert.alert(
        "Permission Required",
        "Please grant notification permission first to test local alerts."
      );
    }
  };

  const togglePref = async (key: keyof NotificationPreferencesState, val: boolean) => {
    await updatePrefs({ [key]: val });
  };

  const CATEGORY_ROWS: Array<{
    key: keyof NotificationPreferencesState;
    label: string;
    desc: string;
  }> = [
    {
      key: "newMessages",
      label: "New Instagram Messages",
      desc: "Incoming customer DMs and replies",
    },
    {
      key: "newOrders",
      label: "New Orders",
      desc: "When a customer or agent creates an order",
    },
    {
      key: "orderUpdates",
      label: "Order Status Updates",
      desc: "Approvals, shipping, and delivery updates",
    },
    {
      key: "lowStockAlerts",
      label: "Low-Stock Alerts",
      desc: "When SKU available stock drops below threshold",
    },
    {
      key: "payments",
      label: "Payment & Refund Updates",
      desc: "Recorded manual payments and refunds",
    },
    {
      key: "agentAssignments",
      label: "Agent Assignment Alerts",
      desc: "When a conversation is assigned to you",
    },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Notification Preferences" showBack />

      <ScrollView contentContainerStyle={styles.content}>
        {/* OS Permission vs Account Preference Banner */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.rowHeader}>
            <Smartphone size={18} color={theme.primary} />
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              Device OS Permission
            </Text>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    osStatus === "granted" ? Colors.emerald[50] : Colors.amber[50],
                },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  {
                    color:
                      osStatus === "granted" ? Colors.emerald[700] : Colors.amber[700],
                  },
                ]}
              >
                {osStatus.toUpperCase()}
              </Text>
            </View>
          </View>

          <Text style={[styles.subText, { color: theme.textMuted }]}>
            {osStatus === "granted"
              ? "Device-level notifications are allowed by your operating system."
              : "OS permission is required before push or local notifications can appear."}
          </Text>

          {inExpoGo && (
            <View style={[styles.expoGoBox, { backgroundColor: Colors.amber[50] }]}>
              <AlertCircle size={15} color={Colors.amber[700]} />
              <Text style={styles.expoGoText}>
                Expo Go (SDK 58): Local notifications are supported. Remote push
                notifications on Android require an EAS development build.
              </Text>
            </View>
          )}

          {statusMessage ? (
            <Text style={[styles.feedbackText, { color: theme.primary }]}>
              {statusMessage}
            </Text>
          ) : null}

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleEnableDeviceNotifications}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Bell size={15} color="#ffffff" />
              <Text style={styles.primaryBtnText}>
                {osStatus === "granted" ? "Sync Device Registration" : "Allow Notifications"}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleTestLocal}
              style={[
                styles.secondaryBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Send size={14} color={theme.text} />
              <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                Test Local
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Delivery Channels */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          DELIVERY CHANNELS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
          ]}
        >
          <View style={[styles.switchRow, { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>
                Push Notifications
              </Text>
              <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                Device alerts when supported by your build
              </Text>
            </View>
            <Switch
              value={prefs.pushEnabled}
              onValueChange={(v) => togglePref("pushEnabled", v)}
              trackColor={{ true: theme.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>
                In-App Notification Center
              </Text>
              <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                Unread badges & feed inside InstaPilot
              </Text>
            </View>
            <Switch
              value={prefs.inAppEnabled}
              onValueChange={(v) => togglePref("inAppEnabled", v)}
              trackColor={{ true: theme.primary }}
            />
          </View>
        </View>

        {/* Event Categories */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          EVENT CATEGORIES
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
          ]}
        >
          {CATEGORY_ROWS.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.switchRow,
                idx < CATEGORY_ROWS.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: theme.border,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: Spacing.md }}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>
                  {item.label}
                </Text>
                <Text style={[styles.rowDesc, { color: theme.textMuted }]}>
                  {item.desc}
                </Text>
              </View>
              <Switch
                value={prefs[item.key]}
                onValueChange={(v) => togglePref(item.key, v)}
                trackColor={{ true: theme.primary }}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, paddingBottom: 36 },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    overflow: "hidden",
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  cardTitle: { ...Typography.h3, flex: 1 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  statusText: { ...Typography.micro, fontWeight: "700" },
  subText: { ...Typography.caption, lineHeight: 18 },
  expoGoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.md,
  },
  expoGoText: {
    ...Typography.caption,
    color: Colors.amber[800],
    flex: 1,
    lineHeight: 17,
  },
  feedbackText: {
    ...Typography.captionBold,
    marginTop: Spacing.sm,
  },
  btnRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: BorderRadius.md,
  },
  primaryBtnText: { ...Typography.captionBold, color: "#ffffff" },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  secondaryBtnText: { ...Typography.captionBold },
  sectionLabel: {
    ...Typography.micro,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  rowTitle: { ...Typography.bodyBold },
  rowDesc: { ...Typography.caption, marginTop: 2 },
});
