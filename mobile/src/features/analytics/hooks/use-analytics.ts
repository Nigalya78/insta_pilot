import { useQuery } from "@tanstack/react-query";
import { analyticsApi, AnalyticsPeriod } from "../services/analytics-api";
import { useWorkspaceStore } from "../../../stores/workspace-store";

export function useMobileAnalytics(period: AnalyticsPeriod) {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  return useQuery({
    queryKey: ["mobile_analytics", slug, period],
    queryFn: () => analyticsApi.getAnalytics(slug!, period),
    enabled: !!slug,
  });
}

export function useLanguageAnalytics() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  return useQuery({
    queryKey: ["language_analytics", slug],
    queryFn: () => analyticsApi.getLanguageAnalytics(slug!),
    enabled: !!slug,
  });
}
