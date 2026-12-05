import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  TrendingUp,
  ShoppingBag,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Bot,
  Globe2,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { useThemeColors } from "../src/theme/use-theme";
import { AppHeader } from "../src/components/AppHeader";
import { LoadingState } from "../src/components/LoadingState";
import {
  useMobileAnalytics,
  useLanguageAnalytics,
} from "../src/features/analytics/hooks/use-analytics";
import { AnalyticsPeriod } from "../src/features/analytics/services/analytics-api";
import { SalesChart } from "../src/features/analytics/components/SalesChart";
import { useT } from "../src/i18n/translations";

const PERIODS: Array<{ key: AnalyticsPeriod; label: string }> = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 Days" },
  { key: "30d", label: "Last 30 Days" },
  { key: "month", label: "This Month" },
];

export default function AnalyticsScreen() {
  const theme = useThemeColors();
  const t = useT();
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");
  const [chartMetric, setChartMetric] = useState<"revenue" | "orders">("revenue");

  const { data, isLoading, isError, error, refetch, isRefetching } =
    useMobileAnalytics(period);
  const { data: langData } = useLanguageAnalytics();

  if (isLoading && !isRefetching) {
    return <LoadingState message="Loading store analytics..." />;
  }

  const kpis = data?.kpis;
  const conv = data?.conversations;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <AppHeader title={t("analytics.title")} showBack showWorkspaceBadge />

      {/* Period Filter Chips */}
      <View
        style={[
          styles.filterBar,
          { backgroundColor: theme.card, borderBottomColor: theme.border },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterContent}
        >
          {PERIODS.map((p) => {
            const active = period === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => setPeriod(p.key)}
                style={[
                  styles.periodChip,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.periodChipText,
                    { color: active ? "#ffffff" : theme.textMuted },
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isError ? (
        <View style={styles.errorWrap}>
          <Text style={[styles.errorTitle, { color: theme.text }]}>
            Could not load analytics
          </Text>
          <Text style={[styles.errorSub, { color: theme.textMuted }]}>
            {error instanceof Error ? error.message : "Network error"}
          </Text>
          <Pressable
            onPress={() => refetch()}
            style={[styles.retryBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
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
          {/* Primary KPI Grid */}
          <View style={styles.kpiGrid}>
            <View
              style={[
                styles.kpiCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <TrendingUp size={16} color={Colors.emerald[600]} />
              <Text style={[styles.kpiValue, { color: theme.text }]}>
                ₹{parseFloat(kpis?.totalRevenue || "0").toLocaleString("en-IN")}
              </Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Total Revenue
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <ShoppingBag size={16} color={theme.primary} />
              <Text style={[styles.kpiValue, { color: theme.text }]}>
                {kpis?.totalOrders ?? 0}
              </Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Total Orders
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <Clock size={16} color={Colors.amber[600]} />
              <Text style={[styles.kpiValue, { color: theme.text }]}>
                {kpis?.pendingOrders ?? 0}
              </Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Pending Orders
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <CheckCircle2 size={16} color={Colors.emerald[600]} />
              <Text style={[styles.kpiValue, { color: theme.text }]}>
                ₹{parseFloat(kpis?.averageOrderValue || "0").toLocaleString("en-IN")}
              </Text>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Avg. Order Value
              </Text>
            </View>
          </View>

          {/* Sales Trend Chart */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Sales Trend
              </Text>
              <View style={[styles.toggleWrap, { backgroundColor: theme.surface }]}>
                <Pressable
                  onPress={() => setChartMetric("revenue")}
                  style={[
                    styles.toggleBtn,
                    chartMetric === "revenue" && { backgroundColor: theme.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: chartMetric === "revenue" ? "#ffffff" : theme.textMuted },
                    ]}
                  >
                    Revenue
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setChartMetric("orders")}
                  style={[
                    styles.toggleBtn,
                    chartMetric === "orders" && { backgroundColor: theme.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: chartMetric === "orders" ? "#ffffff" : theme.textMuted },
                    ]}
                  >
                    Orders
                  </Text>
                </Pressable>
              </View>
            </View>

            <SalesChart data={data?.salesSeries || []} metric={chartMetric} />
          </View>

          {/* Top-Selling Products */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Best-Selling Products
              </Text>
              <Pressable onPress={() => router.push("/inventory/alerts" as any)}>
                <View style={styles.alertPill}>
                  <AlertTriangle size={12} color={Colors.rose[600]} />
                  <Text style={styles.alertPillText}>
                    {kpis?.lowStockProducts ?? 0} Low Stock
                  </Text>
                </View>
              </Pressable>
            </View>

            {!data?.topProducts || data.topProducts.length === 0 ? (
              <Text style={[styles.emptyNote, { color: theme.textMuted }]}>
                No product sales recorded in this period.
              </Text>
            ) : (
              data.topProducts.map((prod, idx) => (
                <View
                  key={`${prod.productId}-${idx}`}
                  style={[
                    styles.listRow,
                    idx < data.topProducts.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                      {prod.productName}
                    </Text>
                    {prod.variantName ? (
                      <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                        {prod.variantName}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.rowValue, { color: theme.text }]}>
                      ₹{prod.revenue.toLocaleString("en-IN")}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                      {prod.unitsSold} sold
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          {/* Conversation & AI Breakdown */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Conversation Analytics
              </Text>
              <MessageSquare size={16} color={theme.primary} />
            </View>

            <View style={styles.convGrid}>
              <View style={[styles.convStat, { backgroundColor: theme.surface }]}>
                <Text style={[styles.convNum, { color: theme.text }]}>
                  {conv?.total ?? 0}
                </Text>
                <Text style={[styles.convLabel, { color: theme.textMuted }]}>Total</Text>
              </View>
              <View style={[styles.convStat, { backgroundColor: theme.surface }]}>
                <Text style={[styles.convNum, { color: Colors.amber[600] }]}>
                  {conv?.unread ?? 0}
                </Text>
                <Text style={[styles.convLabel, { color: theme.textMuted }]}>Unread</Text>
              </View>
              <View style={[styles.convStat, { backgroundColor: theme.surface }]}>
                <Text style={[styles.convNum, { color: Colors.emerald[600] }]}>
                  {conv?.aiHandled ?? 0}
                </Text>
                <Text style={[styles.convLabel, { color: theme.textMuted }]}>AI Active</Text>
              </View>
              <View style={[styles.convStat, { backgroundColor: theme.surface }]}>
                <Text style={[styles.convNum, { color: theme.primary }]}>
                  {conv?.humanHandled ?? 0}
                </Text>
                <Text style={[styles.convLabel, { color: theme.textMuted }]}>Human</Text>
              </View>
            </View>

            <View style={styles.aiMetaRow}>
              <Bot size={14} color={theme.primary} />
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                {kpis?.aiAutomationsCount ?? 0} AI responses generated in selected period
              </Text>
            </View>
          </View>

          {/* Multilingual Customer Breakdown */}
          {langData && langData.breakdown && langData.breakdown.length > 0 ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Customer Languages
                </Text>
                <Globe2 size={16} color={theme.primary} />
              </View>
              {langData.breakdown.slice(0, 5).map((lang) => (
                <View key={lang.languageCode} style={styles.langRow}>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>
                    {lang.languageName}
                  </Text>
                  <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                    {lang.count} ({Math.round(lang.percentage)}%)
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  filterBar: { borderBottomWidth: 1 },
  filterContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  periodChipText: {
    ...Typography.captionBold,
  },
  scrollContent: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    paddingBottom: 32,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  kpiCard: {
    width: "47.8%",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: 4,
  },
  kpiValue: {
    ...Typography.h2,
    marginTop: 4,
  },
  kpiLabel: {
    ...Typography.caption,
  },
  sectionCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.h3,
  },
  toggleWrap: {
    flexDirection: "row",
    borderRadius: BorderRadius.md,
    padding: 3,
    gap: 2,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  toggleText: {
    ...Typography.captionBold,
    fontSize: 11,
  },
  alertPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.rose[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  alertPillText: {
    ...Typography.micro,
    color: Colors.rose[700],
    fontWeight: "700",
  },
  emptyNote: {
    ...Typography.caption,
    paddingVertical: Spacing.md,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm + 2,
  },
  rowTitle: {
    ...Typography.bodyBold,
  },
  rowValue: {
    ...Typography.bodyBold,
  },
  rowSub: {
    ...Typography.caption,
  },
  convGrid: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  convStat: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: "center",
  },
  convNum: {
    ...Typography.h2,
  },
  convLabel: {
    ...Typography.micro,
    marginTop: 2,
  },
  aiMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.md,
  },
  langRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  errorWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  errorTitle: {
    ...Typography.h3,
    marginBottom: 6,
  },
  errorSub: {
    ...Typography.caption,
    marginBottom: Spacing.lg,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  retryText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
});
