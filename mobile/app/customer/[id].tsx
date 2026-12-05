import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  ShoppingBag,
  MessageSquare,
  Plus,
  ChevronRight,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { LoadingState } from "../../src/components/LoadingState";
import { StatusBadge } from "../../src/components/StatusBadge";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { canWriteOrdersAndCustomers } from "../../src/utils/rbac";
import {
  useCustomerDetail,
  useCustomerOrders,
} from "../../src/features/customers/hooks/use-customers";
import { AddAddressModal } from "../../src/features/customers/components/AddAddressModal";

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const canEdit = canWriteOrdersAndCustomers(activeWorkspace?.role);

  const [showAddressModal, setShowAddressModal] = useState(false);

  const {
    data: customer,
    isLoading,
    refetch,
    isRefetching,
  } = useCustomerDetail(activeWorkspace?.slug, id);
  const { data: ordersData, refetch: refetchOrders } = useCustomerOrders(
    activeWorkspace?.slug,
    id
  );

  if (isLoading || !customer) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Customer Details</Text>
        </View>
        <LoadingState message="Loading customer profile..." />
      </SafeAreaView>
    );
  }

  const addresses = customer.addresses || [];
  const orders = ordersData?.orders || customer.orders || [];
  const linkedConversationId = customer.conversations?.[0]?.id;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {customer.name}
        </Text>
        {linkedConversationId && (
          <Pressable
            onPress={() => router.push(`/chat/${linkedConversationId}` as any)}
            style={styles.chatBtn}
          >
            <MessageSquare size={14} color={Colors.primary[700]} />
            <Text style={styles.chatBtnText}>Inbox Chat</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
              refetchOrders();
            }}
            tintColor={Colors.primary[600]}
          />
        }
      >
        {/* Profile Card */}
        <View style={styles.card}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {customer.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.flexOne}>
              <Text style={styles.name}>{customer.name}</Text>
              {customer.instagramUsername ? (
                <Text style={styles.igHandle}>@{customer.instagramUsername}</Text>
              ) : null}
              <Text style={styles.microText}>
                Customer since {new Date(customer.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>

          {customer.phone ? (
            <View style={styles.metaRow}>
              <Phone size={14} color={Colors.slate[400]} />
              <Text style={styles.metaText}>{customer.phone}</Text>
            </View>
          ) : null}
          {customer.email ? (
            <View style={styles.metaRow}>
              <Mail size={14} color={Colors.slate[400]} />
              <Text style={styles.metaText}>{customer.email}</Text>
            </View>
          ) : null}
          {customer.notes ? (
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{customer.notes}</Text>
            </View>
          ) : null}
        </View>

        {/* Address Book */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.titleIconRow}>
              <MapPin size={16} color={Colors.primary[600]} />
              <Text style={styles.sectionTitle}>
                Address Book ({addresses.length})
              </Text>
            </View>
            {canEdit && (
              <Pressable
                onPress={() => setShowAddressModal(true)}
                style={styles.addAddrBtn}
              >
                <Plus size={13} color={Colors.primary[700]} />
                <Text style={styles.addAddrText}>Add Address</Text>
              </Pressable>
            )}
          </View>

          {addresses.length === 0 ? (
            <Text style={styles.emptyText}>No saved delivery addresses.</Text>
          ) : (
            addresses.map((addr) => (
              <View key={addr.id} style={styles.addrBox}>
                <View style={styles.addrTop}>
                  <Text style={styles.boldText}>{addr.fullName}</Text>
                  {addr.isDefault && (
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultText}>Default</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.metaText}>{addr.phone}</Text>
                <Text style={styles.metaText}>
                  {addr.addressLine1}
                  {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                </Text>
                <Text style={styles.metaText}>
                  {addr.city}, {addr.state} {addr.pincode}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Order History */}
        <View style={styles.card}>
          <View style={styles.titleIconRow}>
            <ShoppingBag size={16} color={Colors.primary[600]} />
            <Text style={styles.sectionTitle}>Order History ({orders.length})</Text>
          </View>

          {orders.length === 0 ? (
            <Text style={[styles.emptyText, { marginTop: Spacing.sm }]}>
              This customer has not placed any orders yet.
            </Text>
          ) : (
            orders.map((ord) => (
              <Pressable
                key={ord.id}
                onPress={() => router.push(`/order/${ord.id}` as any)}
                style={({ pressed }) => [
                  styles.orderRow,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.flexOne}>
                  <Text style={styles.boldText}>{ord.orderNumber}</Text>
                  <Text style={styles.microText}>
                    {new Date(ord.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.orderRight}>
                  <Text style={styles.boldText}>
                    ₹{parseFloat(ord.totalAmount || "0").toLocaleString("en-IN")}
                  </Text>
                  <StatusBadge status={ord.orderStatus} type="order" />
                </View>
                <ChevronRight size={16} color={Colors.slate[400]} />
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>

      {activeWorkspace?.slug && (
        <AddAddressModal
          visible={showAddressModal}
          onClose={() => setShowAddressModal(false)}
          workspaceSlug={activeWorkspace.slug}
          customerId={customer.id}
          defaultName={customer.name}
          defaultPhone={customer.phone}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  flexOne: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { padding: Spacing.xs, marginRight: Spacing.sm },
  headerTitle: { ...Typography.h3, color: Colors.slate[900], flex: 1 },
  chatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[50],
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  chatBtnText: { ...Typography.captionBold, color: Colors.primary[700] },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: { ...Typography.h2, color: Colors.primary[700] },
  name: { ...Typography.h3, color: Colors.slate[900] },
  igHandle: { ...Typography.captionBold, color: Colors.primary[600], marginTop: 1 },
  microText: { ...Typography.micro, color: Colors.slate[400], marginTop: 2 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs + 2,
  },
  metaText: { ...Typography.body, color: Colors.slate[700] },
  notesBox: {
    marginTop: Spacing.md,
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[50],
    borderWidth: 1,
    borderColor: Colors.border,
  },
  notesText: { ...Typography.caption, color: Colors.slate[700] },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  titleIconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: { ...Typography.bodyBold, color: Colors.slate[900] },
  addAddrBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[50],
  },
  addAddrText: { ...Typography.captionBold, color: Colors.primary[700] },
  emptyText: { ...Typography.caption, color: Colors.slate[400] },
  addrBox: {
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  addrTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  boldText: { ...Typography.bodyBold, color: Colors.slate[900] },
  defaultBadge: {
    backgroundColor: Colors.emerald[50],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  defaultText: { ...Typography.micro, color: Colors.emerald[700], fontWeight: "700" },
  orderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
    gap: Spacing.sm,
  },
  pressed: { backgroundColor: Colors.slate[50] },
  orderRight: { alignItems: "flex-end", gap: 4 },
});
