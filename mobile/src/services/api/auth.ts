/**
 * Mobile Authentication API Endpoints
 */

import { apiClient } from "./client";
import { MobileUser, WorkspaceSummary } from "../../types";

export interface LoginInput {
  email: string;
  password: string;
  deviceName?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: MobileUser;
  workspaces: WorkspaceSummary[];
}

export interface MeResponse {
  user: MobileUser;
  workspaces: WorkspaceSummary[];
}

export const authApi = {
  login: (data: LoginInput) =>
    apiClient<AuthResponse>("/api/mobile/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  register: (data: RegisterInput) =>
    apiClient<AuthResponse>("/api/mobile/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getMe: () =>
    apiClient<MeResponse>("/api/mobile/auth/me", {
      method: "GET",
      timeoutMs: 5000,
    }),
};

