/**
 * Local Non-Sensitive Preferences Storage for InstaPilot Mobile
 * Utilizes AsyncStorage for user preferences (e.g. selected workspace, UI theme).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const WORKSPACE_SLUG_KEY = "@instapilot_active_workspace";
const APP_LANGUAGE_KEY = "@instapilot_app_language";

export async function saveActiveWorkspaceSlug(slug: string): Promise<void> {
  await AsyncStorage.setItem(WORKSPACE_SLUG_KEY, slug);
}

export async function getActiveWorkspaceSlug(): Promise<string | null> {
  return await AsyncStorage.getItem(WORKSPACE_SLUG_KEY);
}

export async function clearActiveWorkspaceSlug(): Promise<void> {
  await AsyncStorage.removeItem(WORKSPACE_SLUG_KEY);
}

export async function saveAppLanguage(lang: string): Promise<void> {
  await AsyncStorage.setItem(APP_LANGUAGE_KEY, lang);
}

export async function getAppLanguage(): Promise<string | null> {
  return await AsyncStorage.getItem(APP_LANGUAGE_KEY);
}

