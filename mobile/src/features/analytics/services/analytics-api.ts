import { apiClient } from "../../../services/api/client";

export type AnalyticsPeriod = "today" | "7d" | "30d" | "month";

export interface SalesSeriesPoint {
  date: string;
  revenue: number;
  orders: number;
}

export interface TopProductItem {
  productId: string;
  productName: string;
  variantName: string | null;
  unitsSold: number;
  revenue: number;
}

export interface MobileAnalyticsResponse {
  period: string;
  range: {
    startDate: string;
    endDate: string;
  };
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalRevenue: string;
    averageOrderValue: string;
    lowStockProducts: number;
    aiAutomationsCount: number;
  };
  salesSeries: SalesSeriesPoint[];
  ordersByStatus: Record<string, number>;
  ordersBySource: Record<string, number>;
  topProducts: TopProductItem[];
  conversations: {
    total: number;
    unread: number;
    aiHandled: number;
    humanHandled: number;
    paused: number;
  };
}

export interface LanguageAnalyticsResponse {
  workspaceId: string;
  totalEnquiries: number;
  topLanguage: string;
  codeMixedPercentage: number;
  breakdown: Array<{
    languageCode: string;
    languageName: string;
    count: number;
    percentage: number;
    aiHandledCount: number;
    humanHandoffCount: number;
  }>;
  multilingualInsights: string[];
}

export const analyticsApi = {
  getAnalytics: (slug: string, period: AnalyticsPeriod = "30d") =>
    apiClient<MobileAnalyticsResponse>(`/api/mobile/analytics/${slug}`, {
      method: "GET",
      params: { period },
    }),

  getLanguageAnalytics: (slug: string) =>
    apiClient<LanguageAnalyticsResponse>(
      `/api/workspaces/${slug}/ai/language/analytics`,
      { method: "GET" }
    ),
};
