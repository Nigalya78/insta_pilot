/**
 * Mobile Workspaces API Endpoints
 */

import { apiClient } from "./client";
import { WorkspaceSummary } from "../../types";

export interface CreateWorkspaceInput {
  name: string;
  category?: "CLOTHING" | "JEWELLERY" | "FOOD" | "BEAUTY" | "OTHER";
}

export interface CreateWorkspaceResponse {
  message: string;
  workspace: {
    id: string;
    slug: string;
    name: string;
    category: string;
    onboardingCompleted: boolean;
  };
  membership: {
    id: string;
    role: string;
  };
}

export const workspacesApi = {
  list: () =>
    apiClient<{ workspaces: WorkspaceSummary[] }>("/api/workspaces", {
      method: "GET",
    }),

  create: (data: CreateWorkspaceInput) =>
    apiClient<CreateWorkspaceResponse>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};
