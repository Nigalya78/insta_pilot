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
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, User, Phone, Mail, ShoppingBag } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { SearchBar } from "../src/components/SearchBar";
import { LoadingState } from "../src/components/LoadingState";
import { EmptyState } from "../src/components/EmptyState";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { customersApi } from "../src/services/api/customers";

export default function CustomersScreen() {
  const [search, setSearch] = useState("");
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["mobile_customers", activeWorkspace?.slug, search],
    queryFn: () =>
      customersApi.list(activeWorkspace!.slug, {
        search: search.trim() || undefined,
      }),
    enabled: !!activeWorkspace?.slug,
  });

  const customers = data?.customers || [];

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Customer Directory</Text>
      </View>

      <View style={styles.searchContainer}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, phone, or email..."
        />
      </View>

      {isLoading && !isRefetching ? (
        <LoadingState message="Loading customers..." />
      ) : customers.length === 0 ? (
        <EmptyState
          emoji="👥"
          title="No Customers Found"
          description={
            search
              ? "No customer matches your search term."
              : "When customers place orders or message on Instagram, their profiles are stored here."
          }
        />
      ) : (
        <FlatList
          data={customers}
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
            <View style={styles.customerCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {item.name ? item.name.charAt(0).toUpperCase() : "C"}
                </Text>
              </View>

              <View style={styles.customerInfo}>
                <Text style={styles.customerName}>{item.name}</Text>
                {item.phone && (
                  <View style={styles.metaRow}>
                    <Phone size={12} color={Colors.slate[400]} />
                    <Text style={styles.metaText}>{item.phone}</Text>
                  </View>
                )}
                {item.email && (
                  <View style={styles.metaRow}>
                    <Mail size={12} color={Colors.slate[400]} />
                    <Text style={styles.metaText}>{item.email}</Text>
                  </View>
                )}
              </View>

              {item.ordersCount !== undefined && (
                <View style={styles.orderBadge}>
                  <ShoppingBag size={12} color={Colors.primary[700]} />
                  <Text style={styles.orderBadgeText}>
                    {item.ordersCount} orders
                  </Text>
                </View>
              )}
            </View>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: {
    padding: Spacing.xs,
    marginRight: Spacing.xs,
  },
  headerTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  customerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.emerald[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: {
    ...Typography.bodyBold,
    color: Colors.emerald[800],
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  metaText: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  orderBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[50],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  orderBadgeText: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "700",
  },
});

