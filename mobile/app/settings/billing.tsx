import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Sparkles, CheckCircle2, AlertCircle } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { useThemeColors } from "../../src/theme/use-theme";
import { AppHeader } from "../../src/components/AppHeader";
import { LoadingState } from "../../src/components/LoadingState";
import { apiClient } from "../../src/services/api/client";
import { settingsApi } from "../../src/features/settings/services/settings-api";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { canManageCatalogue } from "../../src/utils/rbac";

interface AIUsageQuotaResponse {
  quota?: {
    planTier: string;
    limit: number;
    used: number;
    remaining: number;
    exhausted: boolean;
    periodStart: string;
    periodEnd: string;
  };
  summary?: {
    totalRequests: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
}

const PLANS = [
  { key: "STARTER", name: "Starter", limit: "1,000 AI replies / mo" },
  { key: "GROWTH", name: "Growth", limit: "3,000 AI replies / mo" },
  { key: "PRO", name: "Pro", limit: "8,000 AI replies / mo" },
  { key: "BUSINESS", name: "Business", limit: "20,000 AI replies / mo" },
];

export default function BillingSubscriptionScreen() {
  const theme = useThemeColors();
  const queryClient = useQueryClient();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const slug = activeWorkspace?.slug;
  const canManage = canManageCatalogue(activeWorkspace?.role);

  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["workspace_billing_quota", slug],
    queryFn: () =>
      apiClient<AIUsageQuotaResponse>(`/api/workspaces/${slug}/ai/usage?limit=5`, {
        method: "GET",
      }),
    enabled: !!slug,
  });

  if (isLoading && !isRefetching) {
    return <LoadingState message="Loading subscription & quota..." />;
  }

  const quota = data?.quota;
  const planTier = quota?.planTier || "STARTER";
  const used = quota?.used ?? 0;
  const limit = quota?.limit ?? 1000;
  const remaining = quota?.remaining ?? Math.max(0, limit - used);
  const exhausted = quota?.exhausted ?? false;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const handleSwitchPlan = (targetPlanKey: string, targetPlanName: string) => {
    if (!slug || !canManage || targetPlanKey === planTier) return;
    Alert.alert(
      "Update Subscription Plan",
      `Switch ${activeWorkspace?.name || "workspace"} to the ${targetPlanName} plan?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            setSwitchingPlan(targetPlanKey);
            try {
              await settingsApi.updateAISettings(slug, {
                planTier: targetPlanKey,
              } as Record<string, unknown>);
              await queryClient.invalidateQueries({
                queryKey: ["workspace_billing_quota", slug],
              });
              await refetch();
              Alert.alert("Plan Updated", `Active plan is now ${targetPlanName}.`);
            } catch (err) {
              Alert.alert(
                "Update Failed",
                err instanceof Error ? err.message : "Could not update plan."
              );
            } finally {
              setSwitchingPlan(null);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title="Subscription & Quota" showBack showWorkspaceBadge />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor={theme.primary}
          />
        }
      >
        {isError ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardSub, { color: Colors.rose[600] }]}>
              Unable to load subscription quota right now. Pull to refresh.
            </Text>
          </View>
        ) : (
          <>
            {/* Current Plan Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
                  <CreditCard size={20} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {planTier} Plan
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Monthly AI reply allowance
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: exhausted
                        ? Colors.rose[50]
                        : Colors.emerald[50],
                    },
                  ]}
                >
                  {exhausted ? (
                    <AlertCircle size={12} color={Colors.rose[600]} />
                  ) : (
                    <CheckCircle2 size={12} color={Colors.emerald[600]} />
                  )}
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: exhausted ? Colors.rose[600] : Colors.emerald[700],
                      },
                    ]}
                  >
                    {exhausted ? "EXHAUSTED" : "ACTIVE"}
                  </Text>
                </View>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: theme.primary },
                  ]}
                />
              </View>

              <View style={styles.statsRow}>
                <View style={[styles.statBox, { backgroundColor: theme.surface }]}>
                  <Text style={[styles.statVal, { color: theme.text }]}>
                    {used.toLocaleString()}
                  </Text>
                  <Text style={[styles.statLbl, { color: theme.textMuted }]}>Used</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.surface }]}>
                  <Text style={[styles.statVal, { color: theme.primary }]}>
                    {remaining.toLocaleString()}
                  </Text>
                  <Text style={[styles.statLbl, { color: theme.textMuted }]}>
                    Remaining
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.surface }]}>
                  <Text style={[styles.statVal, { color: theme.text }]}>
                    {limit.toLocaleString()}
                  </Text>
                  <Text style={[styles.statLbl, { color: theme.textMuted }]}>Limit</Text>
                </View>
              </View>
            </View>

            {/* Available Plans */}
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
              AVAILABLE PLANS {canManage ? "(TAP TO SWITCH)" : ""}
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.border, padding: 0 },
              ]}
            >
              {PLANS.map((p, idx) => {
                const isCurrent = p.key === planTier;
                const isUpdating = switchingPlan === p.key;
                return (
                  <Pressable
                    key={p.key}
                    disabled={!canManage || isCurrent || switchingPlan !== null}
                    onPress={() => handleSwitchPlan(p.key, p.name)}
                    style={[
                      styles.planRow,
                      idx < PLANS.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                      <Sparkles
                        size={16}
                        color={isCurrent ? theme.primary : theme.textMuted}
                      />
                      <View>
                        <Text style={[styles.planName, { color: theme.text }]}>
                          {p.name}
                        </Text>
                        <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                          {p.limit}
                        </Text>
                      </View>
                    </View>
                    {isUpdating ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : isCurrent ? (
                      <View
                        style={[
                          styles.currentBadge,
                          { backgroundColor: theme.primarySoft },
                        ]}
                      >
                        <Text style={[styles.currentText, { color: theme.primary }]}>
                          Current
                        </Text>
                      </View>
                    ) : canManage ? (
                      <Text style={[styles.selectText, { color: theme.primary }]}>
                        Select
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 36 },
  card: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    overflow: "hidden",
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
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  statusText: { ...Typography.micro, fontWeight: "700" },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: Spacing.md,
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  statsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  statBox: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: "center",
  },
  statVal: { ...Typography.h3 },
  statLbl: { ...Typography.micro, marginTop: 2 },
  sectionLabel: {
    ...Typography.micro,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginTop: Spacing.sm,
  },
  planRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
  },
  planName: { ...Typography.bodyBold },
  currentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  currentText: { ...Typography.micro, fontWeight: "700" },
  selectText: { ...Typography.captionBold },
});
