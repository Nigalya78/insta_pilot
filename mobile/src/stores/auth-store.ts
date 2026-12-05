/**
 * Mobile Authentication Store (Zustand)
 * Manages user authentication state, token persistence, and automatic session restoration.
 */

import { create } from "zustand";
import { MobileUser, WorkspaceSummary } from "../types";
import { saveAuthToken, getAuthToken, deleteAuthToken } from "../services/storage/secure-store";
import { authApi } from "../services/api/auth";
import { setOnUnauthorizedHandler } from "../services/api/client";

interface AuthState {
  user: MobileUser | null;
  token: string | null;
  workspaces: WorkspaceSummary[];
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  setAuthData: (token: string, user: MobileUser, workspaces: WorkspaceSummary[]) => Promise<void>;
  updateUser: (user: MobileUser) => void;
  updateWorkspaces: (workspaces: WorkspaceSummary[]) => void;
  logout: () => Promise<void>;
  restoreSession: () => Promise<boolean>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  // Wire 401 callback to auto-logout
  setOnUnauthorizedHandler(() => {
    get().logout();
  });

  return {
    user: null,
    token: null,
    workspaces: [],
    isAuthenticated: false,
    isLoading: true,
    error: null,

    setAuthData: async (token, user, workspaces) => {
      await saveAuthToken(token);
      set({
        token,
        user,
        workspaces,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    },

    updateUser: (user) => {
      set({ user });
    },

    updateWorkspaces: (workspaces) => {
      set({ workspaces });
    },

    logout: async () => {
      try {
        const { unregisterPushDeviceOnLogout } = await import(
          "../features/notifications/services/push-service"
        );
        await unregisterPushDeviceOnLogout();
      } catch {
        // Never block logout
      }
      await deleteAuthToken();
      set({
        user: null,
        token: null,
        workspaces: [],
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    },

    restoreSession: async () => {
      set({ isLoading: true, error: null });
      try {
        const token = await getAuthToken();
        if (!token) {
          set({ isLoading: false, isAuthenticated: false });
          return false;
        }

        const data = await authApi.getMe();
        set({
          token,
          user: data.user,
          workspaces: data.workspaces,
          isAuthenticated: true,
          isLoading: false,
        });
        return true;
      } catch (err) {
        console.warn("Session restore failed, clearing token:", err);
        await deleteAuthToken();
        set({
          user: null,
          token: null,
          workspaces: [],
          isAuthenticated: false,
          isLoading: false,
        });
        return false;
      }
    },

    clearError: () => set({ error: null }),
  };
});

