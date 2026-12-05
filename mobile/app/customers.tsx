import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  ArrowLeft,
  Phone,
  Mail,
  ShoppingBag,
  Plus,
  X,
  ChevronRight,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../src/theme";
import { SearchBar } from "../src/components/SearchBar";
import { LoadingState } from "../src/components/LoadingState";
import { EmptyState } from "../src/components/EmptyState";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { useWorkspaceStore } from "../src/stores/workspace-store";
import { useDebounce } from "../src/hooks/use-debounce";
import { canWriteOrdersAndCustomers } from "../src/utils/rbac";
import {
  useInfiniteCustomers,
  useCreateCustomer,
} from "../src/features/customers/hooks/use-customers";
import { CustomerListItem } from "../src/features/customers/types";

type CustomerSegment = "ALL" | "WITH_ORDERS" | "REPEAT" | "NO_ORDERS";

const SEGMENTS: Array<{ id: CustomerSegment; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "WITH_ORDERS", label: "With Orders" },
  { id: "REPEAT", label: "Repeat Buyers" },
  { id: "NO_ORDERS", label: "No Orders" },
];

export default function CustomersScreen() {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<CustomerSegment>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const debouncedSearch = useDebounce(search, 300);
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canCreate = canWriteOrdersAndCustomers(activeWorkspace?.role);

  const {
    customers,
    totalCount,
    isLoading,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteCustomers(activeWorkspace?.slug, debouncedSearch);

  const createMutation = useCreateCustomer(activeWorkspace?.slug);

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const count = c.ordersCount ?? c._count?.orders ?? 0;
      if (segment === "WITH_ORDERS") return count > 0;
      if (segment === "REPEAT") return count >= 2;
      if (segment === "NO_ORDERS") return count === 0;
      return true;
    });
  }, [customers, segment]);

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert("Name Required", "Customer name is required.");
      return;
    }
    try {
      const res = await createMutation.mutateAsync({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
      });
      setShowAddModal(false);
      setName("");
      setPhone("");
      setEmail("");
      router.push(`/customer/${res.customer.id}` as any);
    } catch (err) {
      Alert.alert(
        "Failed",
        err instanceof Error ? err.message : "Could not create customer."
      );
    }
  };

  const renderItem = useCallback(({ item }: { item: CustomerListItem }) => {
    const ordersCount = item.ordersCount ?? item._count?.orders ?? 0;
    return (
      <Pressable
        onPress={() => router.push(`/customer/${item.id}` as any)}
        style={({ pressed }) => [styles.customerCard, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.name ? item.name.charAt(0).toUpperCase() : "C"}
          </Text>
        </View>

        <View style={styles.customerInfo}>
          <Text style={styles.customerName}>{item.name}</Text>
          {item.instagramUsername ? (
            <Text style={styles.igHandle}>@{item.instagramUsername}</Text>
          ) : null}
          {item.phone ? (
            <View style={styles.metaRow}>
              <Phone size={12} color={Colors.slate[400]} />
              <Text style={styles.metaText}>{item.phone}</Text>
            </View>
          ) : null}
          {item.email ? (
            <View style={styles.metaRow}>
              <Mail size={12} color={Colors.slate[400]} />
              <Text style={styles.metaText}>{item.email}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.rightCol}>
          <View style={styles.orderBadge}>
            <ShoppingBag size={12} color={Colors.primary[700]} />
            <Text style={styles.orderBadgeText}>{ordersCount}</Text>
          </View>
          <ChevronRight size={16} color={Colors.slate[400]} />
        </View>
      </Pressable>
    );
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle}>Customers ({totalCount})</Text>
        {canCreate && (
          <Pressable
            onPress={() => setShowAddModal(true)}
            style={styles.addBtn}
          >
            <Plus size={15} color="#ffffff" />
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.searchContainer}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone, email, or @username..."
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.segmentRow}
        >
          {SEGMENTS.map((s) => {
            const active = segment === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => setSegment(s.id)}
                style={[styles.segPill, active && styles.segPillActive]}
              >
                <Text
                  style={[styles.segText, active && styles.segTextActive]}
                >
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading && !isRefetching && customers.length === 0 ? (
        <LoadingState message="Loading customers..." />
      ) : filteredCustomers.length === 0 ? (
        <EmptyState
          title="No Customers Found"
          description={
            search || segment !== "ALL"
              ? "No customers match your current filter."
              : "Customers appear here when they place orders or message on Instagram."
          }
        />
      ) : (
        <FlatList
          data={filteredCustomers}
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
              </View>
            ) : undefined
          }
        />
      )}

      {/* Add Customer Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Customer</Text>
              <Pressable onPress={() => setShowAddModal(false)}>
                <X size={20} color={Colors.slate[600]} />
              </Pressable>
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Full Name *"
              placeholderTextColor={Colors.slate[400]}
              style={styles.input}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="Phone Number"
              placeholderTextColor={Colors.slate[400]}
              style={styles.input}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Email Address"
              placeholderTextColor={Colors.slate[400]}
              style={styles.input}
            />
            <PrimaryButton
              title="Create Customer"
              onPress={handleCreate}
              loading={createMutation.isPending}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backButton: { padding: Spacing.xs, marginRight: Spacing.sm },
  headerTitle: { ...Typography.h3, color: Colors.slate[900], flex: 1 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  addBtnText: { ...Typography.captionBold, color: "#ffffff" },
  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  segmentRow: {
    flexDirection: "row",
    gap: Spacing.xs + 2,
    paddingTop: Spacing.sm,
  },
  segPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
    borderWidth: 1,
    borderColor: Colors.slate[200],
  },
  segPillActive: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  segText: { ...Typography.captionBold, color: Colors.slate[600] },
  segTextActive: { color: Colors.primary[700] },
  listContent: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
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
  pressed: { backgroundColor: Colors.slate[50] },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: { ...Typography.bodyBold, color: Colors.primary[700] },
  customerInfo: { flex: 1 },
  customerName: { ...Typography.bodyBold, color: Colors.slate[900] },
  igHandle: { ...Typography.caption, color: Colors.primary[600], marginTop: 1 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  metaText: { ...Typography.caption, color: Colors.slate[500] },
  rightCol: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  orderBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  orderBadgeText: { ...Typography.micro, color: Colors.primary[700], fontWeight: "700" },
  footerLoader: { paddingVertical: Spacing.md, alignItems: "center" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  modalTitle: { ...Typography.h3, color: Colors.slate[900] },
  input: {
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    ...Typography.body,
    color: Colors.slate[900],
  },
});
