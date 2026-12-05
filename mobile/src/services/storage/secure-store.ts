/**
 * Secure Token Storage for InstaPilot Mobile
 * Utilizes Android KeyStore & iOS Keychain via Expo SecureStore.
 * Never stores authentication tokens in AsyncStorage or plaintext.
 */

import * as SecureStore from "expo-secure-store";

const AUTH_TOKEN_KEY = "instapilot_auth_token_v1";

// In-memory cache avoids hitting the native KeyStore/Keychain bridge on every API request
let cachedToken: string | null | undefined = undefined;

export async function saveAuthToken(token: string): Promise<void> {
  try {
    cachedToken = token;
    await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch (error) {
    console.error("Failed to securely store auth token:", error);
    throw error;
  }
}

export async function getAuthToken(): Promise<string | null> {
  if (cachedToken !== undefined) {
    return cachedToken;
  }
  try {
    const stored = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
    cachedToken = stored;
    return stored;
  } catch (error) {
    console.error("Failed to read secure auth token:", error);
    return null;
  }
}

export async function deleteAuthToken(): Promise<void> {
  try {
    cachedToken = null;
    await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
  } catch (error) {
    console.error("Failed to delete secure auth token:", error);
  }
}

