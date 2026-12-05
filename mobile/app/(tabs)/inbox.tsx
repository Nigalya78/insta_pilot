import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AlertCircle, RefreshCw } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { AppHeader } from "../../src/components/AppHeader";
import { SearchBar } from "../../src/components/SearchBar";
import { ConversationCard } from "../../src/components/ConversationCard";
import { ConversationSkeleton } from "../../src/components/ConversationSkeleton";
import { EmptyState } from "../../src/components/EmptyState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { useDebounce } from "../../src/hooks/use-debounce";
import {
  InboxFilterType,
  useInboxConversations,
} from "../../src/hooks/use-conversations";
import { MobileConversation } from "../../src/types";

const INBOX_FILTERS: Array<{ id: InboxFilterType; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "UNREAD", label: "Unread" },
  { id: "ASSIGNED_TO_ME", label: "Assigned to me" },
  { id: "AI_ACTIVE", label: "AI Active" },
  { id: "HUMAN_ACTIVE", label: "Human Active" },
  { id: "PAUSED", label: "Paused" },
];

export default function InboxScreen() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<InboxFilterType>("ALL");
  const debouncedSearch = useDebounce(search, 300);

  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const {
    conversations,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInboxConversations(activeWorkspace?.slug, activeFilter, debouncedSearch);

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: MobileConversation }) => (
      <ConversationCard
        conversation={item}
        onPress={() => router.push(`/chat/${item.id}` as any)}
      />
    ),
    []
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader title="Instagram Inbox" showWorkspaceBadge />

      <View style={styles.searchContainer}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search customer name or @username..."
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {INBOX_FILTERS.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setActiveFilter(f.id)}
                style={[styles.filterPill, isActive && styles.filterPillActive]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    isActive && styles.filterPillTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && conversations.length === 0 ? (
        <ConversationSkeleton count={6} />
      ) : isError && conversations.length === 0 ? (
        <View style={styles.errorContainer}>
          <AlertCircle size={36} color={Colors.rose[500]} />
          <Text style={styles.errorTitle}>Failed to load conversations</Text>
          <Text style={styles.errorSubtitle}>
            {error instanceof Error ? error.message : "Please check your connection and try again."}
          </Text>
          <Pressable onPress={() => refetch()} style={styles.retryButton}>
            <RefreshCw size={16} color="#ffffff" />
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : conversations.length === 0 ? (
        <EmptyState
          title="No Conversations Found"
          description={
            search || activeFilter !== "ALL"
              ? "No conversations match your current search or filter."
              : "When customers message your connected Instagram account, their DMs will appear here."
          }
        />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={true}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                refetch();
              }}
              tintColor={Colors.primary[600]}
            />
          }
          renderItem={renderItem}
          ListFooterComponent={
            isFetchingNextPage ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={Colors.primary[600]} />
                <Text style={styles.footerLoaderText}>Loading more conversations...</Text>
              </View>
            ) : undefined
          }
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
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.xs + 2,
    paddingTop: Spacing.sm,
    paddingBottom: 2,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  filterPillActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  filterPillText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  filterPillTextActive: {
    color: Colors.primary[700],
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  errorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
  },
  errorTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginTop: Spacing.md,
  },
  errorSubtitle: {
    ...Typography.body,
    color: Colors.slate[500],
    textAlign: "center",
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
  },
  retryText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
  footerLoader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  footerLoaderText: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
});
