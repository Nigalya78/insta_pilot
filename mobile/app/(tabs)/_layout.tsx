import React from "react";
import { Tabs } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Home, MessageSquare, ShoppingBag, Package, Menu } from "lucide-react-native";
import { useThemeColors } from "../../src/theme/use-theme";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { dashboardApi } from "../../src/services/api/dashboard";
import { useNotificationUnreadCount } from "../../src/features/notifications/hooks/use-notifications";
import { useT } from "../../src/i18n/translations";

export default function TabLayout() {
  const theme = useThemeColors();
  const t = useT();
  const slug = useWorkspaceStore((s) => s.activeWorkspace?.slug);

  const { data: summary } = useQuery({
    queryKey: ["dashboard_summary", slug],
    queryFn: () => dashboardApi.getSummary(slug!),
    enabled: !!slug,
  });

  const { unreadCount: notifUnreadCount } = useNotificationUnreadCount();
  const inboxUnread = summary?.metrics?.unreadConversations || 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t("tabs.home"),
          tabBarIcon: ({ color, size }) => <Home size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: t("tabs.inbox"),
          tabBarBadge: inboxUnread > 0 ? inboxUnread : undefined,
          tabBarIcon: ({ color, size }) => <MessageSquare size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t("tabs.orders"),
          tabBarIcon: ({ color, size }) => <ShoppingBag size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: t("tabs.products"),
          tabBarIcon: ({ color, size }) => <Package size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t("tabs.more"),
          tabBarBadge: notifUnreadCount > 0 ? notifUnreadCount : undefined,
          tabBarIcon: ({ color, size }) => <Menu size={size - 2} color={color} />,
        }}
      />
    </Tabs>
  );
}
