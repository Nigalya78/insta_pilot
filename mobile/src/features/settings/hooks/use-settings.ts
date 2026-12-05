import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsApi, BusinessProfileData, WorkspaceAISettingsData } from "../services/settings-api";
import { useWorkspaceStore } from "../../../stores/workspace-store";

export function useBusinessProfile() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  return useQuery({
    queryKey: ["business_profile", slug],
    queryFn: () => settingsApi.getBusinessProfile(slug!),
    enabled: !!slug,
  });
}

export function useUpdateBusinessProfile() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Partial<BusinessProfileData>) =>
      settingsApi.updateBusinessProfile(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business_profile", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
    },
  });
}

export function useWorkspaceAISettings() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  return useQuery({
    queryKey: ["workspace_ai_settings", slug],
    queryFn: () => settingsApi.getAISettings(slug!),
    enabled: !!slug,
  });
}

export function useUpdateWorkspaceAISettings() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Partial<WorkspaceAISettingsData>) =>
      settingsApi.updateAISettings(slug!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace_ai_settings", slug] });
    },
  });
}

export function useConnectedAccounts() {
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  const instagramQuery = useQuery({
    queryKey: ["instagram_accounts", slug],
    queryFn: () => settingsApi.getInstagramAccounts(slug!),
    enabled: !!slug,
  });

  const shippingQuery = useQuery({
    queryKey: ["shipping_config", slug],
    queryFn: () => settingsApi.getShippingConfig(slug!),
    enabled: !!slug,
  });

  return {
    instagramQuery,
    shippingQuery,
  };
}
