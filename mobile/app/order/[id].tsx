import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  MapPin,
  User,
  ShoppingBag,
  CreditCard,
  Truck,
  CheckCircle,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { StatusBadge } from "../../src/components/StatusBadge";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { ordersApi } from "../../src/services/api/orders";

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["mobile_order_detail", activeWorkspace?.slug, id],
    queryFn: () => ordersApi.getById(activeWorkspace!.slug, id!),
    enabled: !!activeWorkspace?.slug && !!id,
  });

  const rawOrder: any = (data as any)?.order ?? data;
  const order = rawOrder?.id ? rawOrder : null;
  const orderStatus = order?.orderStatus || order?.status || "PENDING_APPROVAL";
  const paymentStatus = order?.paymentStatus || "UNPAID";
  const address = order?.deliveryAddressSnapshot || order?.shippingAddressSnapshot;
  const shippingFee = order?.shippingAmount ?? order?.shippingFee;

  // Mutation: Status Transition
  const transitionMutation = useMutation({
    mutationFn: (targetStatus: string) =>
      ordersApi.updateStatus(activeWorkspace!.slug, id!, targetStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mobile_order_detail", activeWorkspace?.slug, id],
      });
      queryClient.invalidateQueries({
        queryKey: ["mobile_orders", activeWorkspace?.slug],
      });
      queryClient.invalidateQueries({
        queryKey: ["mobile_dashboard_summary", activeWorkspace?.slug],
      });
      Alert.alert("Success", "Order status updated successfully.");
    },
    onError: (err: any) => {
      Alert.alert("Transition Error", err.message || "Failed to update order status.");
    },
  });

  const handleStatusChange = (newStatus: string, label: string) => {
    Alert.alert(
      "Confirm Status Update",
      `Are you sure you want to change order status to ${label}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: () => transitionMutation.mutate(newStatus),
        },
      ]
    );
  };

  if (isLoading || !order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Order Details</Text>
        </View>
        <LoadingState message="Loading order information..." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>#{order.orderNumber}</Text>
          <Text style={styles.headerDate}>
            {new Date(order.createdAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Status Bar */}
        <View style={styles.statusCard}>
          <View style={styles.statusCol}>
            <Text style={styles.statusLabel}>FULFILLMENT</Text>
            <StatusBadge status={orderStatus} type="order" />
          </View>
          <View style={styles.dividerVertical} />
          <View style={styles.statusCol}>
            <Text style={styles.statusLabel}>PAYMENT</Text>
            <StatusBadge status={paymentStatus} type="payment" />
          </View>
        </View>

        {/* Customer Info Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <User size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Customer Details</Text>
          </View>
          <Text style={styles.customerName}>{order.customer?.name || "Direct Customer"}</Text>
          {order.customer?.phone && (
            <Text style={styles.customerMeta}>📞 {order.customer.phone}</Text>
          )}
          {order.customer?.email && (
            <Text style={styles.customerMeta}>✉️ {order.customer.email}</Text>
          )}

          {address && (
            <View style={styles.addressBox}>
              <MapPin size={16} color={Colors.slate[500]} />
              <View style={styles.addressContent}>
                <Text style={styles.addressLine}>
                  {address.street || address.line1 || address.addressLine1}
                </Text>
                <Text style={styles.addressLine}>
                  {address.city}, {address.state} - {address.postalCode || address.pincode}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Items Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <ShoppingBag size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Order Items</Text>
          </View>

          {order.items?.map((item: any, idx: number) => (
            <View
              key={item.id || idx}
              style={[
                styles.itemRow,
                idx !== (order.items?.length || 0) - 1 && styles.itemRowBorder,
              ]}
            >
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>
                  {item.productNameSnapshot || item.name || "Product"}
                </Text>
                <Text style={styles.itemQty}>
                  Qty: {item.quantity} × ₹
                  {parseFloat(item.unitPriceSnapshot || item.unitPrice || 0).toLocaleString("en-IN")}
                </Text>
              </View>
              <Text style={styles.itemTotal}>
                ₹
                {(
                  (item.quantity || 1) *
                  parseFloat(item.unitPriceSnapshot || item.unitPrice || 0)
                ).toLocaleString("en-IN")}
              </Text>
            </View>
          ))}
        </View>

        {/* Payment & Charges Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <CreditCard size={18} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Order Total</Text>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Subtotal</Text>
            <Text style={styles.priceValue}>
              ₹{parseFloat(order.subtotal || order.totalAmount).toLocaleString("en-IN")}
            </Text>
          </View>

          {shippingFee && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Shipping Fee</Text>
              <Text style={styles.priceValue}>
                ₹{parseFloat(shippingFee).toLocaleString("en-IN")}
              </Text>
            </View>
          )}

          <View style={[styles.priceRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Grand Total</Text>
            <Text style={styles.totalValue}>
              ₹{parseFloat(order.totalAmount).toLocaleString("en-IN")}
            </Text>
          </View>
        </View>

        {/* Status Transition Actions */}
        <View style={styles.actionsSection}>
          <Text style={styles.actionsTitle}>UPDATE FULFILLMENT STATUS</Text>

          {orderStatus === "PENDING_APPROVAL" && (
            <Pressable
              onPress={() => handleStatusChange("PROCESSING", "Processing")}
              disabled={transitionMutation.isPending}
              style={styles.actionBtnPrimary}
            >
              {transitionMutation.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <CheckCircle size={18} color="#ffffff" />
                  <Text style={styles.actionBtnPrimaryText}>Approve & Move to Processing</Text>
                </>
              )}
            </Pressable>
          )}

          {orderStatus === "PROCESSING" && (
            <Pressable
              onPress={() => handleStatusChange("READY_TO_SHIP", "Ready to Ship")}
              disabled={transitionMutation.isPending}
              style={styles.actionBtnPrimary}
            >
              {transitionMutation.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Truck size={18} color="#ffffff" />
                  <Text style={styles.actionBtnPrimaryText}>Mark Ready to Ship</Text>
                </>
              )}
            </Pressable>
          )}

          {orderStatus === "READY_TO_SHIP" && (
            <Pressable
              onPress={() => handleStatusChange("SHIPPED", "Shipped")}
              disabled={transitionMutation.isPending}
              style={styles.actionBtnPrimary}
            >
              {transitionMutation.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <Truck size={18} color="#ffffff" />
                  <Text style={styles.actionBtnPrimaryText}>Mark Shipped (In Transit)</Text>
                </>
              )}
            </Pressable>
          )}

          {orderStatus === "SHIPPED" && (
            <Pressable
              onPress={() => handleStatusChange("DELIVERED", "Delivered")}
              disabled={transitionMutation.isPending}
              style={styles.actionBtnPrimary}
            >
              {transitionMutation.isPending ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <>
                  <CheckCircle size={18} color="#ffffff" />
                  <Text style={styles.actionBtnPrimaryText}>Mark as Delivered</Text>
                </>
              )}
            </Pressable>
          )}

          {orderStatus !== "CANCELLED" && orderStatus !== "DELIVERED" && (
            <Pressable
              onPress={() => handleStatusChange("CANCELLED", "Cancelled")}
              disabled={transitionMutation.isPending}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel Order</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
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
  headerTitleContainer: {
    flex: 1,
  },
  headerTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  headerDate: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  statusCard: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    alignItems: "center",
  },
  statusCol: {
    flex: 1,
    alignItems: "center",
  },
  dividerVertical: {
    width: 1,
    height: 36,
    backgroundColor: Colors.border,
  },
  statusLabel: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontWeight: "700",
    marginBottom: 4,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: Spacing.sm,
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  customerName: {
    ...Typography.bodyBold,
    color: Colors.slate[800],
  },
  customerMeta: {
    ...Typography.micro,
    color: Colors.slate[600],
    marginTop: 2,
  },
  addressBox: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: Colors.slate[50],
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  addressContent: {
    flex: 1,
  },
  addressLine: {
    ...Typography.micro,
    color: Colors.slate[700],
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    ...Typography.body,
    fontWeight: "600",
    color: Colors.slate[900],
  },
  itemQty: {
    ...Typography.micro,
    color: Colors.slate[500],
    marginTop: 2,
  },
  itemTotal: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  priceLabel: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  priceValue: {
    ...Typography.micro,
    fontWeight: "600",
    color: Colors.slate[800],
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
    marginTop: Spacing.xs,
  },
  totalLabel: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  totalValue: {
    ...Typography.subheading,
    fontWeight: "700",
    color: Colors.primary[700],
  },
  actionsSection: {
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  actionsTitle: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontWeight: "700",
    letterSpacing: 0.5,
    marginLeft: Spacing.xs,
  },
  actionBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary[600],
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
  actionBtnPrimaryText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  cancelBtnText: {
    ...Typography.micro,
    color: Colors.rose[600],
    fontWeight: "600",
  },
});

