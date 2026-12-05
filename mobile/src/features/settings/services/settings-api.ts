import { apiClient } from "../../../services/api/client";

export interface BusinessProfileData {
  id: string;
  businessName: string;
  businessDescription: string | null;
  businessCategory: string;
  businessEmail: string | null;
  businessPhone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  pincode: string | null;
  currency: string;
  timezone: string;
  defaultLanguage: string;
}

export interface WorkspaceDetailsResponse {
  tenant: {
    id: string;
    name: string;
    slug: string;
    category: string;
    onboardingCompleted: boolean;
  };
  role: string;
}

export interface BusinessProfileResponse {
  profile: BusinessProfileData | null;
}

export interface WorkspaceAISettingsData {
  id: string;
  isEnabled: boolean;
  tone: string;
  language: string;
  appLanguage: string;
  welcomeMessage: string | null;
  customInstructions: string | null;
  autoReplyEnabled: boolean;
  requireHumanApproval: boolean;
}

export interface InstagramConnectionsResponse {
  isConfigured: boolean;
  missingVariables: string[];
  accounts: Array<{
    id: string;
    username: string;
    displayName: string | null;
    status: string;
    connectedAt?: string;
  }>;
}

export interface ShippingConfigResponse {
  id: string;
  defaultProvider: string;
  flatRate: string | number;
  freeShippingThreshold: string | number | null;
  enableFreeShipping: boolean;
  hasShiprocketPassword?: boolean;
}

export const settingsApi = {
  getWorkspaceDetails: (slug: string) =>
    apiClient<WorkspaceDetailsResponse>(`/api/workspaces/${slug}`, { method: "GET" }),

  getBusinessProfile: (slug: string) =>
    apiClient<BusinessProfileResponse>(`/api/workspaces/${slug}/profile`, {
      method: "GET",
    }),

  updateBusinessProfile: (slug: string, payload: Partial<BusinessProfileData>) =>
    apiClient<{ message: string; profile: BusinessProfileData }>(
      `/api/workspaces/${slug}/profile`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  getAISettings: (slug: string) =>
    apiClient<{ settings: WorkspaceAISettingsData }>(
      `/api/workspaces/${slug}/ai/settings`,
      { method: "GET" }
    ),

  updateAISettings: (slug: string, payload: Partial<WorkspaceAISettingsData>) =>
    apiClient<{ settings: WorkspaceAISettingsData }>(
      `/api/workspaces/${slug}/ai/settings`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),

  getInstagramAccounts: (slug: string) =>
    apiClient<InstagramConnectionsResponse>(`/api/workspaces/${slug}/instagram`, {
      method: "GET",
    }),

  initiateInstagramConnect: (slug: string) =>
    apiClient<{ authorizationUrl?: string; url?: string }>(
      `/api/workspaces/${slug}/instagram`,
      { method: "POST" }
    ),

  disconnectInstagramAccount: (slug: string, accountId: string) =>
    apiClient<{ success?: boolean; message?: string }>(
      `/api/workspaces/${slug}/instagram/${accountId}/disconnect`,
      { method: "POST" }
    ),

  getShippingConfig: (slug: string) =>
    apiClient<ShippingConfigResponse>(`/api/workspaces/${slug}/shipping/config`, {
      method: "GET",
    }),

  updateUserProfile: (payload: {
    name?: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    apiClient<{
      message?: string;
      user: { id: string; name: string; email: string; image?: string | null };
    }>("/api/mobile/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
