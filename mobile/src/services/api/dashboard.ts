/**
 * Mobile Dashboard API Endpoints
 */

import { apiClient } from "./client";
import { DashboardSummaryResponse } from "../../types";

export const dashboardApi = {
  getSummary: (slug: string) =>
    apiClient<DashboardSummaryResponse>(`/api/mobile/dashboard/${slug}/summary`, {
      method: "GET",
    }),
};

