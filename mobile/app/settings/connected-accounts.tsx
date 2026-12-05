import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Linking,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Instagram,
  Truck,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Unlink,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import { LoadingState } from "../../src/components/LoadingState";
import { useConnectedAccounts } from "../../src/features/settings/hooks/use-settings";
import { settingsApi } from "../../src/features/settings/services/settings-api";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { canManageCatalogue } from "../../src/utils/rbac";

export default function ConnectedAccountsScreen() {
  const theme = useThemeColors();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canManage = canManageCatalogue(activeWorkspace?.role);

  const { instagramQuery, shippingQuery } = useConnectedAccounts();
  const [busy, setBusy] = useState(false);

  if (instagramQuery.isLoading && shippingQuery.isLoading) {
    return <LoadingState message="Loading connected integrations..." />;
  }

  const igData = instagramQuery.data;
  const shipData = shippingQuery.data;

  const handleConnectInstagram = async () => {
    if (!activeWorkspace?.slug || !canManage) return;
    setBusy(true);
    try {
      const res = await settingsApi.initiateInstagramConnect(activeWorkspace.slug);
      const authUrl = res.authorizationUrl || res.url;
      if (!authUrl) {
        Alert.alert("Unavailable", "Instagram OAuth URL was not returned by the server.");
        return;
      }
      await Linking.openURL(authUrl);
    } catch (err) {
      Alert.alert(
        "Connection Error",
        err instanceof Error ? err.message : "Could not initiate Instagram connection."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectInstagram = (accountId: string, username: string) => {
    if (!activeWorkspace?.slug || !canManage) return;
    Alert.alert(
      "Disconnect Instagram",
      `Disconnect @${username} from ${activeWorkspace.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await settingsApi.disconnectInstagramAccount(
                activeWorkspace.slug,
                accountId
              );
              await instagramQuery.refetch();
            } catch (err) {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Failed to disconnect account."
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Connected Accounts" showBack showWorkspaceBadge />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={instagramQuery.isRefetching || shippingQuery.isRefetching}
            onRefresh={() => {
              instagramQuery.refetch();
              shippingQuery.refetch();
            }}
            tintColor={theme.primary}
          />
        }
      >
        {/* Instagram & Meta Status */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconBox, { backgroundColor: Colors.rose[50] }]}>
              <Instagram size={20} color={Colors.rose[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                Instagram & Meta Graph API
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                {igData?.isConfigured
                  ? "Meta app credentials configured on server"
                  : "Meta app configuration incomplete on server"}
              </Text>
            </View>
            {igData?.isConfigured ? (
              <CheckCircle2 size={18} color={Colors.emerald[600]} />
            ) : (
              <AlertCircle size={18} color={Colors.amber[600]} />
            )}
          </View>

          {igData?.accounts && igData.accounts.length > 0 ? (
            igData.accounts.map((acc) => (
              <View
                key={acc.id}
                style={[styles.accountRow, { backgroundColor: theme.surface }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.accountName, { color: theme.text }]}>
                    @{acc.username}
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Status: {acc.status}
                  </Text>
                </View>
                {canManage && acc.status === "CONNECTED" && (
                  <Pressable
                    onPress={() => handleDisconnectInstagram(acc.id, acc.username)}
                    disabled={busy}
                    style={styles.disconnectBtn}
                  >
                    <Unlink size={14} color={Colors.rose[600]} />
                    <Text style={styles.disconnectText}>Disconnect</Text>
                  </Pressable>
                )}
              </View>
            ))
          ) : (
            <Text style={[styles.emptyNote, { color: theme.textMuted }]}>
              No Instagram Business account connected yet.
            </Text>
          )}

          {igData && !igData.isConfigured && igData.missingVariables?.length > 0 && (
            <View style={[styles.missingBox, { backgroundColor: Colors.amber[50] }]}>
              <Text style={styles.missingTitle}>
                Server Meta credentials required:
              </Text>
              <Text style={styles.missingList}>
                {igData.missingVariables.join(", ")}
              </Text>
            </View>
          )}

          {canManage && (
            <Pressable
              onPress={handleConnectInstagram}
              disabled={busy || !igData?.isConfigured}
              style={[
                styles.connectBtn,
                {
                  backgroundColor: igData?.isConfigured ? theme.primary : theme.surface,
                  opacity: busy || !igData?.isConfigured ? 0.65 : 1,
                },
              ]}
            >
              <ExternalLink
                size={15}
                color={igData?.isConfigured ? "#ffffff" : theme.textMuted}
              />
              <Text
                style={[
                  styles.connectBtnText,
                  { color: igData?.isConfigured ? "#ffffff" : theme.textMuted },
                ]}
              >
                {igData?.isConfigured
                  ? "Connect Instagram via Meta OAuth"
                  : "Configure Meta Env Keys to Connect"}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Shipping & Logistics */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
              <Truck size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                Shipping & Courier
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Default provider: {shipData?.defaultProvider || "MANUAL"}
              </Text>
            </View>
          </View>

          <View style={[styles.metaGrid, { backgroundColor: theme.surface }]}>
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: theme.textMuted }]}>
                Flat Rate Shipping
              </Text>
              <Text style={[styles.metaValue, { color: theme.text }]}>
                ₹{shipData?.flatRate ?? "0"}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: theme.textMuted }]}>
                Free Shipping
              </Text>
              <Text style={[styles.metaValue, { color: theme.text }]}>
                {shipData?.enableFreeShipping
                  ? `Above ₹${shipData.freeShippingThreshold ?? 0}`
                  : "Disabled"}
              </Text>
            </View>
          </View>
        </View>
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
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { ...Typography.h3 },
  cardSub: { ...Typography.caption, marginTop: 2 },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  accountName: { ...Typography.bodyBold },
  disconnectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.rose[50],
  },
  disconnectText: { ...Typography.captionBold, color: Colors.rose[600] },
  emptyNote: { ...Typography.caption, marginBottom: Spacing.md },
  connectBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  connectBtnText: { ...Typography.bodyBold, color: "#ffffff" },
  metaGrid: {
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  metaLabel: { ...Typography.caption },
  metaValue: { ...Typography.captionBold },
  missingBox: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  missingTitle: {
    ...Typography.captionBold,
    color: Colors.amber[800],
  },
  missingList: {
    ...Typography.micro,
    color: Colors.amber[700],
    marginTop: 2,
  },
});
