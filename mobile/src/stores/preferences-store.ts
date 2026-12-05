/**
 * Mobile Local Preferences Store (Zustand + AsyncStorage)
 * Stores genuinely device-specific UI preferences (theme, app language,
 * notification category toggles, and local notification read markers).
 * Sensitive credentials are NEVER stored here.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";
export type AppLanguageCode = "en" | "hi" | "ta" | "te" | "ml" | "kn";

export interface NotificationPreferencesState {
  pushEnabled: boolean;
  inAppEnabled: boolean;
  newMessages: boolean;
  newOrders: boolean;
  orderUpdates: boolean;
  lowStockAlerts: boolean;
  payments: boolean;
  agentAssignments: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferencesState = {
  pushEnabled: true,
  inAppEnabled: true,
  newMessages: true,
  newOrders: true,
  orderUpdates: true,
  lowStockAlerts: true,
  payments: true,
  agentAssignments: true,
};

const STORAGE_KEYS = {
  THEME_MODE: "@instapilot_theme_mode",
  APP_LANGUAGE: "@instapilot_app_language",
  NOTIFICATION_PREFS: "@instapilot_notification_prefs",
  READ_NOTIFICATIONS: "@instapilot_read_notifications",
  REGISTERED_PUSH_TOKEN: "@instapilot_registered_push_token",
};

interface PreferencesStoreState {
  hydrated: boolean;
  themeMode: ThemeMode;
  appLanguage: AppLanguageCode;
  notificationPrefs: NotificationPreferencesState;
  readNotificationIds: Record<string, string[]>;
  registeredPushToken: string | null;

  hydrate: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setAppLanguage: (lang: AppLanguageCode) => Promise<void>;
  updateNotificationPrefs: (patch: Partial<NotificationPreferencesState>) => Promise<void>;
  markNotificationRead: (workspaceSlug: string, id: string) => Promise<void>;
  markAllNotificationsRead: (workspaceSlug: string, ids: string[]) => Promise<void>;
  setRegisteredPushToken: (token: string | null) => Promise<void>;
  clearOnLogout: () => Promise<void>;
}

export const usePreferencesStore = create<PreferencesStoreState>((set, get) => ({
  hydrated: false,
  themeMode: "system",
  appLanguage: "en",
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
  readNotificationIds: {},
  registeredPushToken: null,

  hydrate: async () => {
    try {
      const [themeRaw, langRaw, notifRaw, readRaw, tokenRaw] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.THEME_MODE),
        AsyncStorage.getItem(STORAGE_KEYS.APP_LANGUAGE),
        AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATION_PREFS),
        AsyncStorage.getItem(STORAGE_KEYS.READ_NOTIFICATIONS),
        AsyncStorage.getItem(STORAGE_KEYS.REGISTERED_PUSH_TOKEN),
      ]);

      const themeMode: ThemeMode =
        themeRaw === "light" || themeRaw === "dark" || themeRaw === "system"
          ? themeRaw
          : "system";

      const validLangs: AppLanguageCode[] = ["en", "hi", "ta", "te", "ml", "kn"];
      const appLanguage: AppLanguageCode = validLangs.includes(langRaw as AppLanguageCode)
        ? (langRaw as AppLanguageCode)
        : "en";

      let notificationPrefs = DEFAULT_NOTIFICATION_PREFS;
      if (notifRaw) {
        notificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(notifRaw) };
      }

      let readNotificationIds: Record<string, string[]> = {};
      if (readRaw) {
        readNotificationIds = JSON.parse(readRaw);
      }

      set({
        hydrated: true,
        themeMode,
        appLanguage,
        notificationPrefs,
        readNotificationIds,
        registeredPushToken: tokenRaw || null,
      });
    } catch {
      set({ hydrated: true });
    }
  },

  setThemeMode: async (mode) => {
    set({ themeMode: mode });
    await AsyncStorage.setItem(STORAGE_KEYS.THEME_MODE, mode);
  },

  setAppLanguage: async (lang) => {
    set({ appLanguage: lang });
    await AsyncStorage.setItem(STORAGE_KEYS.APP_LANGUAGE, lang);
  },

  updateNotificationPrefs: async (patch) => {
    const next = { ...get().notificationPrefs, ...patch };
    set({ notificationPrefs: next });
    await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATION_PREFS, JSON.stringify(next));
  },

  markNotificationRead: async (workspaceSlug, id) => {
    const current = get().readNotificationIds;
    const existing = current[workspaceSlug] || [];
    if (existing.includes(id)) return;
    const updatedList = [id, ...existing].slice(0, 200);
    const next = { ...current, [workspaceSlug]: updatedList };
    set({ readNotificationIds: next });
    await AsyncStorage.setItem(STORAGE_KEYS.READ_NOTIFICATIONS, JSON.stringify(next));
  },

  markAllNotificationsRead: async (workspaceSlug, ids) => {
    const current = get().readNotificationIds;
    const existing = current[workspaceSlug] || [];
    const merged = Array.from(new Set([...ids, ...existing])).slice(0, 250);
    const next = { ...current, [workspaceSlug]: merged };
    set({ readNotificationIds: next });
    await AsyncStorage.setItem(STORAGE_KEYS.READ_NOTIFICATIONS, JSON.stringify(next));
  },

  setRegisteredPushToken: async (token) => {
    set({ registeredPushToken: token });
    if (token) {
      await AsyncStorage.setItem(STORAGE_KEYS.REGISTERED_PUSH_TOKEN, token);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.REGISTERED_PUSH_TOKEN);
    }
  },

  clearOnLogout: async () => {
    set({
      readNotificationIds: {},
      registeredPushToken: null,
    });
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_KEYS.READ_NOTIFICATIONS),
      AsyncStorage.removeItem(STORAGE_KEYS.REGISTERED_PUSH_TOKEN),
    ]);
  },
}));
