import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { MessageSquare } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { SearchBar } from "../../src/components/SearchBar";
import { ConversationCard } from "../../src/components/ConversationCard";
import { EmptyState } from "../../src/components/EmptyState";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { conversationsApi } from "../../src/services/api/conversations";

export default function InboxScreen() {
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["inbox_conversations", activeWorkspace?.slug, search, unreadOnly],
    queryFn: () =>
      conversationsApi.list(activeWorkspace!.slug, {
        search: search.trim() || undefined,
        unreadOnly: unreadOnly ? true : undefined,
      }),
    enabled: !!activeWorkspace?.slug,
  });

  const conversations = data?.conversations || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader title="Instagram Inbox" showWorkspaceBadge />

      <View style={styles.searchContainer}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search customer username or name..."
        />

        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setUnreadOnly(!unreadOnly)}
            style={[
              styles.filterPill,
              unreadOnly && styles.filterPillActive,
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
                unreadOnly && styles.filterPillTextActive,
              ]}
            >
              {unreadOnly ? "✓ Showing Unread Only" : "Filter Unread"}
            </Text>
          </Pressable>
        </View>
      </View>

      {isLoading && !isRefetching ? (
        <LoadingState message="Loading Instagram conversations..." />
      ) : conversations.length === 0 ? (
        <EmptyState
          emoji="💬"
          title="No Conversations Found"
          description={
            search
              ? "No customer matches your search criteria."
              : "When customers message your connected Instagram page, their enquiries will appear here."
          }
        />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={Colors.primary[600]}
            />
          }
          renderItem={({ item }) => (
            <ConversationCard
              conversation={item}
              onPress={() => router.push(`/chat/${item.id}` as any)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterRow: {
    flexDirection: "row",
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  filterPillActive: {
    backgroundColor: Colors.primary[100],
  },
  filterPillText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
    fontSize: 11,
  },
  filterPillTextActive: {
    color: Colors.primary[700],
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
});

