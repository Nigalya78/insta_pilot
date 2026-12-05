/**
 * Centralized Mobile API Client for InstaPilot
 * Attaches SecureStore Bearer tokens and Auth.js cookies to all backend requests.
 * Normalizes error responses and handles session expiration gracefully.
 */

import { Platform } from "react-native";
import Constants from "expo-constants";
import { getAuthToken, deleteAuthToken } from "../storage/secure-store";

export function getApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // Auto-detect PC IP from Expo bundler (automatically works on physical phone over Wi-Fi!)
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any)?.manifest2?.extra?.expoClient?.hostUri ||
    (Constants as any)?.manifest?.debuggerHost;

  if (hostUri) {
    const hostIp = hostUri.split(":")[0];
    if (hostIp && hostIp !== "localhost" && hostIp !== "127.0.0.1") {
      return `http://${hostIp}:3000`;
    }
  }

  // Default fallback for physical device on current developer Wi-Fi network
  return Platform.select({
    android: "http://10.248.163.99:3000",
    default: "http://localhost:3000",
  });
}

export const API_BASE_URL = getApiBaseUrl();

export class ApiError extends Error {
  public status: number;
  public details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorizedHandler(handler: () => void) {
  onUnauthorizedCallback = handler;
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { params, headers, timeoutMs = 15000, ...customConfig } = options;
  const baseUrl = getApiBaseUrl();

  let url = endpoint.startsWith("http")
    ? endpoint
    : `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null) {
        searchParams.append(key, String(val));
      }
    }
    const query = searchParams.toString();
    if (query) {
      url += (url.includes("?") ? "&" : "?") + query;
    }
  }

  const token = await getAuthToken();

  const reqHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(headers as Record<string, string>),
  };

  if (token) {
    reqHeaders["Authorization"] = `Bearer ${token}`;
    reqHeaders["Cookie"] = `authjs.session-token=${token}`;
  }

  // AbortController to guarantee requests never hang indefinitely
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...customConfig,
      headers: reqHeaders,
      signal: controller.signal,
    });

    clearTimeout(timer);

    const isAuthEndpoint =
      endpoint.includes("/api/mobile/auth/login") ||
      endpoint.includes("/api/mobile/auth/register");

    if (res.status === 401 && !isAuthEndpoint) {
      console.warn(`[API] 401 Unauthorized on ${endpoint}`);
      if (onUnauthorizedCallback) {
        await deleteAuthToken();
        onUnauthorizedCallback();
      }
      throw new ApiError("Session expired. Please log in again.", 401);
    }

    if (!res.ok) {
      let errorBody: { error?: string; message?: string; details?: unknown } = {};
      try {
        errorBody = await res.json();
      } catch {
        errorBody = { message: res.statusText || "Request failed" };
      }
      const message = errorBody.error || errorBody.message || `Request failed with status ${res.status}`;
      throw new ApiError(message, res.status, errorBody.details);
    }

    return (await res.json()) as T;
  } catch (error) {
    clearTimeout(timer);

    if (error instanceof ApiError) {
      throw error;
    }

    const isAbort = (error as Error)?.name === "AbortError";
    const msg = isAbort
      ? `Connection timed out connecting to ${baseUrl}. Please ensure the InstaPilot dev server is running on the host PC with '-H 0.0.0.0'.`
      : ((error as Error)?.message || "Network error. Please check your connection.");

    throw new ApiError(msg, 0);
  }
}
