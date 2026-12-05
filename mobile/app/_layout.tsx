import React, { useCallback, useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useAuthStore } from "../src/stores/auth-store";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { usePreferencesStore } from "../src/stores/preferences-store";
import { useThemeColors } from "../src/theme/use-theme";
import { useIsAppActive } from "../src/hooks/use-app-state";
import { configureForegroundNotifications } from "../src/features/notifications/services/push-service";

configureForegroundNotifications();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minute fresh cache across tab switches
      gcTime: 1000 * 60 * 15, // Retain cache for 15 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function RootLayout() {
  const restoreSession = useAuthStore((s) => s.restoreSession);
  const initWorkspace = useWorkspaceStore((s) => s.initWorkspace);
  const hydratePrefs = usePreferencesStore((s) => s.hydrate);
  const theme = useThemeColors();

  const handleForeground = useCallback(() => {
    if (useAuthStore.getState().isAuthenticated) {
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary"] });
      queryClient.invalidateQueries({ queryKey: ["mobile_notifications_badge"] });
    }
  }, []);

  useIsAppActive(handleForeground);

  useEffect(() => {
    async function init() {
      await hydratePrefs();
      const restored = await restoreSession();
      if (restored) {
        const latestWorkspaces = useAuthStore.getState().workspaces;
        if (latestWorkspaces.length > 0) {
          await initWorkspace(latestWorkspaces);
        }
      }
    }
    init();
  }, [restoreSession, initWorkspace, hydratePrefs]);

  // Push & local notification tap handler (Expo Go compatible)
  useEffect(() => {
    let subscription: Notifications.EventSubscription | undefined;
    try {
      subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as
          | {
              type?: string;
              conversationId?: string;
              orderId?: string;
              productId?: string;
              entityType?: string;
              entityId?: string;
              workspaceSlug?: string;
            }
          | undefined;
        if (!data) return;

        const { isAuthenticated, workspaces } = useAuthStore.getState();
        if (!isAuthenticated) return;

        if (data.workspaceSlug) {
          const matched = workspaces.find((w) => w.slug === data.workspaceSlug);
          if (!matched) return;
          useWorkspaceStore.getState().setActiveWorkspace(matched);
        }

        if (data.conversationId || data.entityType === "conversation") {
          const targetId = data.conversationId || data.entityId;
          if (!targetId) return;
          queryClient.invalidateQueries({ queryKey: ["inbox_conversations"] });
          queryClient.invalidateQueries({ queryKey: ["mobile_chat_thread"] });
          router.push(`/chat/${targetId}` as any);
          return;
        }

        if (data.orderId || data.entityType === "order") {
          const targetId = data.orderId || data.entityId;
          if (!targetId) return;
          queryClient.invalidateQueries({ queryKey: ["orders_list"] });
          router.push(`/order/${targetId}` as any);
          return;
        }

        if (data.entityType === "inventory") {
          queryClient.invalidateQueries({ queryKey: ["inventory_alerts"] });
          router.push("/inventory/alerts" as any);
          return;
        }

        if (data.productId || data.entityType === "product") {
          const targetId = data.productId || data.entityId;
          if (!targetId) return;
          router.push(`/product/${targetId}` as any);
          return;
        }

        if (data.type === "SYSTEM_TEST") {
          router.push("/notifications" as any);
        }
      });
    } catch {
      // Notifications listener not available in current environment
    }

    return () => {
      subscription?.remove();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style={theme.isDark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.background },
            animation: "fade_from_bottom",
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
          <Stack.Screen name="(onboarding)" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          <Stack.Screen
            name="chat/[id]"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="order/[id]"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="order/create"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="customers"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="customer/[id]"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="product/[id]"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="product/create"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="product/[id]/edit"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="inventory"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="inventory/movements"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="inventory/alerts"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="notifications"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="analytics"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/index"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/workspace"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/profile"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/notifications"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/language"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/connected-accounts"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="settings/billing"
            options={{
              headerShown: false,
              animation: "slide_from_right",
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

