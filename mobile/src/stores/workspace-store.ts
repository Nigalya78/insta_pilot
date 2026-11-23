/**
 * Mobile Active Workspace Store (Zustand)
 * Tracks the seller's currently active workspace and persists choice to AsyncStorage.
 */

import { create } from "zustand";
import { WorkspaceSummary } from "../types";
import { saveActiveWorkspaceSlug, getActiveWorkspaceSlug } from "../services/storage/async-storage";

interface WorkspaceState {
  activeWorkspace: WorkspaceSummary | null;
  setActiveWorkspace: (workspace: WorkspaceSummary) => Promise<void>;
  initWorkspace: (availableWorkspaces: WorkspaceSummary[]) => Promise<WorkspaceSummary | null>;
  resetWorkspace: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeWorkspace: null,

  setActiveWorkspace: async (workspace) => {
    await saveActiveWorkspaceSlug(workspace.slug);
    set({ activeWorkspace: workspace });
  },

  initWorkspace: async (availableWorkspaces) => {
    if (availableWorkspaces.length === 0) {
      set({ activeWorkspace: null });
      return null;
    }

    const savedSlug = await getActiveWorkspaceSlug();
    const matched = availableWorkspaces.find((w) => w.slug === savedSlug);
    const selected = matched || availableWorkspaces[0];

    await saveActiveWorkspaceSlug(selected.slug);
    set({ activeWorkspace: selected });
    return selected;
  },

  resetWorkspace: () => {
    set({ activeWorkspace: null });
  },
}));

