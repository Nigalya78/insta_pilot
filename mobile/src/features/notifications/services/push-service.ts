/**
 * Mobile Push & Local Notification Service
 * Handles OS permission checks, Expo Go compatibility detection (Expo SDK 58+),
 * local notification testing, device token registration, and logout unregistration.
 */

import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { notificationsApi } from "./notifications-api";
import { usePreferencesStore } from "../../../stores/preferences-store";

export type PushRegistrationStatus =
  | "REGISTERED"
  | "LOCAL_ONLY_EXPO_GO"
  | "PERMISSION_DENIED"
  | "UNAVAILABLE"
  | "ERROR";

export interface PushRegistrationResult {
  status: PushRegistrationStatus;
  token?: string;
  message: string;
}

export function isRunningInExpoGo(): boolean {
  return (
    Constants.appOwnership === "expo" ||
    Constants.executionEnvironment === "storeClient"
  );
}

/**
 * Configures foreground notification presentation behavior.
 */
export function configureForegroundNotifications(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Ignore in environments without notification support
  }
}

export async function getNotificationPermissionStatus(): Promise<
  "granted" | "denied" | "undetermined"
> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.granted || perms.status === "granted") return "granted";
    if (perms.canAskAgain === false || perms.status === "denied") return "denied";
    return "undetermined";
  } catch {
    return "undetermined";
  }
}

export async function requestAndRegisterPushDevice(
  workspaceSlug?: string
): Promise<PushRegistrationResult> {
  try {
    const current = await Notifications.getPermissionsAsync();
    let finalStatus = current.status;

    if (finalStatus !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== "granted") {
      return {
        status: "PERMISSION_DENIED",
        message: "Notification permission was denied at the OS level.",
      };
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "InstaPilot Alerts",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    if (isRunningInExpoGo() && Platform.OS === "android") {
      return {
        status: "LOCAL_ONLY_EXPO_GO",
        message:
          "Expo Go (SDK 58) supports local notifications only on Android. Remote push requires an EAS development build.",
      };
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig
        ?.projectId;

    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );

    const token = tokenResponse.data;
    if (!token) {
      return {
        status: "UNAVAILABLE",
        message: "Could not obtain Expo push token on this device.",
      };
    }

    const appVersion = Constants.expoConfig?.version || "1.0.0";
    await notificationsApi.registerDevice({
      workspaceSlug,
      deviceToken: token,
      platform: Platform.OS === "ios" ? "IOS" : "ANDROID",
      deviceName: Constants.deviceName || undefined,
      appVersion,
    });

    await usePreferencesStore.getState().setRegisteredPushToken(token);

    return {
      status: "REGISTERED",
      token,
      message: "Device registered for push notifications.",
    };
  } catch (err) {
    return {
      status: "ERROR",
      message:
        err instanceof Error
          ? err.message
          : "Unable to register device for push notifications.",
    };
  }
}

export async function unregisterPushDeviceOnLogout(): Promise<void> {
  try {
    const token = usePreferencesStore.getState().registeredPushToken;
    await notificationsApi.unregisterDevice(token);
  } catch {
    // Do not block logout if network is unavailable
  } finally {
    await usePreferencesStore.getState().clearOnLogout();
  }
}

export async function sendLocalTestNotification(
  workspaceSlug?: string
): Promise<boolean> {
  try {
    const status = await getNotificationPermissionStatus();
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== "granted") return false;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "InstaPilot Test Alert",
        body: "Local notifications are working. Tap to open Notification Center.",
        data: {
          type: "SYSTEM_TEST",
          workspaceSlug,
        },
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}
