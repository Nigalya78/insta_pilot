import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Linking,
  TextInput,
  Modal,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import {
  ArrowLeft,
  MapPin,
  User,
  ShoppingBag,
  CreditCard,
  Truck,
  Clock,
  MessageSquare,
  ChevronRight,
  RotateCcw,
  ExternalLink,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { StatusBadge } from "../../src/components/StatusBadge";
import { LoadingState } from "../../src/components/LoadingState";
import { PrimaryButton } from "../../src/components/PrimaryButton";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import {
  canCancelOrRejectOrder,
  canProcessRefunds,
  canRecordPayments,
  canWriteOrdersAndCustomers,
} from "../../src/utils/rbac";
import {
  useOrderDetail,
  useOrderPayments,
  useOrderTransitions,
  useTransitionOrder,
} from "../../src/features/orders/hooks/use-orders";
import { OrderStatus } from "../../src/features/orders/types";
import { PaymentModal } from "../../src/features/orders/components/PaymentModal";
import { RefundModal } from "../../src/features/orders/components/RefundModal";

function formatINR(val?: string | number | null): string {
  const num = typeof val === "number" ? val : parseFloat(val || "0");
  return `₹${(isNaN(num) ? 0 : num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const role = activeWorkspace?.role;

  const canTransition = canWriteOrdersAndCustomers(role);
  const canCancelReject = canCancelOrRejectOrder(role);
  const canPay = canRecordPayments(role);
  const canRefund = canProcessRefunds(role);

  const { data: order, isLoading, refetch, isRefetching } = useOrderDetail(
    activeWorkspace?.slug,
    id
  );
  const { data: transitionsData } = useOrderTransitions(
    activeWorkspace?.slug,
    id
  );
  const { data: paymentsData } = useOrderPayments(activeWorkspace?.slug, id);
  const transitionMutation = useTransitionOrder(activeWorkspace?.slug, id);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [refundTarget, setRefundTarget] = useState<{
    paymentId: string;
    amount: string;
  } | null>(null);
  const [reasonModalTarget, setReasonModalTarget] = useState<OrderStatus | null>(
    null
  );
  const [transitionReason, setTransitionReason] = useState("");

  if (isLoading || !order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={22} color={Colors.slate[800]} />
          </Pressable>
          <Text style={styles.headerTitle}>Order Detail</Text>
        </View>
        <LoadingState message="Loading order details..." />
      </SafeAreaView>
    );
  }

  const address = order.deliveryAddressSnapshot || order.shippingAddressSnapshot;
  const items = order.items || [];
  const history = order.statusHistory || [];
  const shipments = order.shipments || [];
  const payments = paymentsData?.payments || order.payments || [];
  const paidAmount = paymentsData?.paidAmount || order.paidAmount || "0";
  const outstandingAmount =
    paymentsData?.outstandingAmount || order.outstandingAmount || order.totalAmount;
  const refundedAmount = paymentsData?.refundedAmount || order.refundedAmount || "0";

  // Permitted transitions directly from backend state machine, filtered by RBAC
  const allowedTransitions = (transitionsData?.allowedTransitions || []).filter(
    (status) => {
      if (status === "CANCELLED" || status === "REJECTED") {
        return canCancelReject;
      }
      return canTransition;
    }
  );

  const handleTransitionPress = (targetStatus: OrderStatus) => {
    if (targetStatus === "CANCELLED" || targetStatus === "REJECTED") {
      setTransitionReason("");
      setReasonModalTarget(targetStatus);
      return;
    }

    Alert.alert(
      "Confirm Status Update",
      `Move order ${order.orderNumber} to ${targetStatus.replace(/_/g, " ")}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            try {
              await transitionMutation.mutateAsync({ targetStatus });
              Alert.alert("Updated", `Order moved to ${targetStatus}.`);
            } catch (err) {
              Alert.alert(
                "Transition Failed",
                err instanceof Error ? err.message : "Could not update status."
              );
            }
          },
        },
      ]
    );
  };

  const handleReasonSubmit = async () => {
    if (!reasonModalTarget) return;
    if (!transitionReason.trim()) {
      Alert.alert("Reason Required", "Please provide a reason for this action.");
      return;
    }
    try {
      await transitionMutation.mutateAsync({
        targetStatus: reasonModalTarget,
        reason: transitionReason.trim(),
      });
      setReasonModalTarget(null);
      Alert.alert("Updated", `Order marked as ${reasonModalTarget}.`);
    } catch (err) {
      Alert.alert(
        "Action Failed",
        err instanceof Error ? err.message : "Could not update order status."
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>
        <View style={styles.headerTitleCol}>
          <Text style={styles.headerTitle}>{order.orderNumber}</Text>
          <Text style={styles.headerSub}>
            {new Date(order.createdAt).toLocaleString()} · {order.source}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor={Colors.primary[600]}
          />
        }
      >
        {/* Status Summary Card */}
        <View style={styles.card}>
          <View style={styles.badgeRow}>
            <StatusBadge status={order.orderStatus} type="order" />
            <StatusBadge status={order.paymentStatus} type="payment" />
          </View>

          {allowedTransitions.length > 0 && (
            <View style={styles.transitionsWrap}>
              <Text style={styles.subSectionLabel}>Next Valid Actions</Text>
              <View style={styles.transitionBtnRow}>
                {allowedTransitions.map((nextStatus) => {
                  const isDestructive =
                    nextStatus === "CANCELLED" || nextStatus === "REJECTED";
                  return (
                    <Pressable
                      key={nextStatus}
                      disabled={transitionMutation.isPending}
                      onPress={() => handleTransitionPress(nextStatus)}
                      style={[
                        styles.transitionBtn,
                        isDestructive && styles.transitionBtnDanger,
                      ]}
                    >
                      <Text
                        style={[
                          styles.transitionBtnText,
                          isDestructive && styles.transitionBtnDangerText,
                        ]}
                      >
                        {nextStatus.replace(/_/g, " ")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* Customer Info Card */}
        {order.customer && (
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <User size={16} color={Colors.primary[600]} />
                <Text style={styles.cardTitle}>Customer</Text>
              </View>
              {order.conversationId && (
                <Pressable
                  onPress={() =>
                    router.push(`/chat/${order.conversationId}` as any)
                  }
                  style={styles.chatLinkBtn}
                >
                  <MessageSquare size={13} color={Colors.primary[700]} />
                  <Text style={styles.chatLinkText}>Open Chat</Text>
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() =>
                router.push(`/customer/${order.customer!.id}` as any)
              }
              style={styles.customerLinkRow}
            >
              <View style={styles.flexOne}>
                <Text style={styles.boldText}>{order.customer.name}</Text>
                {order.customer.phone ? (
                  <Text style={styles.mutedText}>{order.customer.phone}</Text>
                ) : null}
                {order.customer.email ? (
                  <Text style={styles.mutedText}>{order.customer.email}</Text>
                ) : null}
              </View>
              <ChevronRight size={18} color={Colors.slate[400]} />
            </Pressable>
          </View>
        )}

        {/* Order Items (Immutable Snapshots) */}
        <View style={styles.card}>
          <View style={styles.cardHeaderLeft}>
            <ShoppingBag size={16} color={Colors.primary[600]} />
            <Text style={styles.cardTitle}>Order Items ({items.length})</Text>
          </View>
          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.flexOne}>
                <Text style={styles.itemName}>{item.productNameSnapshot}</Text>
                <Text style={styles.itemMeta}>
                  {item.variantNameSnapshot ? `${item.variantNameSnapshot} · ` : ""}
                  SKU: {item.skuSnapshot}
                </Text>
                <Text style={styles.itemMeta}>
                  {item.quantity} × {formatINR(item.unitPrice)}
                </Text>
              </View>
              <Text style={styles.itemTotal}>{formatINR(item.lineTotal)}</Text>
            </View>
          ))}
        </View>

        {/* Pricing Breakdown (Authoritative Backend Values) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pricing & Balance</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Subtotal</Text>
            <Text style={styles.priceVal}>{formatINR(order.subtotal)}</Text>
          </View>
          {parseFloat(order.discountAmount || "0") > 0 && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Discount</Text>
              <Text style={[styles.priceVal, { color: Colors.emerald[700] }]}>
                -{formatINR(order.discountAmount)}
              </Text>
            </View>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Shipping</Text>
            <Text style={styles.priceVal}>{formatINR(order.shippingAmount)}</Text>
          </View>
          {parseFloat(order.taxAmount || "0") > 0 && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Tax</Text>
              <Text style={styles.priceVal}>{formatINR(order.taxAmount)}</Text>
            </View>
          )}
          <View style={[styles.priceRow, styles.totalDivider]}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalVal}>{formatINR(order.totalAmount)}</Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Paid</Text>
            <Text style={[styles.priceVal, { color: Colors.emerald[700] }]}>
              {formatINR(paidAmount)}
            </Text>
          </View>
          {parseFloat(refundedAmount) > 0 && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Refunded</Text>
              <Text style={[styles.priceVal, { color: Colors.rose[600] }]}>
                {formatINR(refundedAmount)}
              </Text>
            </View>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Outstanding</Text>
            <Text style={[styles.priceVal, { color: Colors.amber[700] }]}>
              {formatINR(outstandingAmount)}
            </Text>
          </View>
        </View>

        {/* Payments & Refunds */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardHeaderLeft}>
              <CreditCard size={16} color={Colors.primary[600]} />
              <Text style={styles.cardTitle}>Payments ({payments.length})</Text>
            </View>
            {canPay && parseFloat(outstandingAmount) > 0 && (
              <Pressable
                onPress={() => setShowPaymentModal(true)}
                style={styles.recordPayBtn}
              >
                <Text style={styles.recordPayText}>+ Record Payment</Text>
              </Pressable>
            )}
          </View>

          {payments.length === 0 ? (
            <Text style={styles.mutedText}>No payments recorded yet.</Text>
          ) : (
            payments.map((pay) => (
              <View key={pay.id} style={styles.paymentItem}>
                <View style={styles.paymentTop}>
                  <Text style={styles.boldText}>
                    {pay.paymentMethod} · {formatINR(pay.amount)}
                  </Text>
                  <StatusBadge status={pay.status} type="payment" />
                </View>
                {pay.transactionReference ? (
                  <Text style={styles.mutedText}>
                    Ref: {pay.transactionReference}
                  </Text>
                ) : null}
                <Text style={styles.microText}>
                  {new Date(pay.paidAt || pay.createdAt).toLocaleString()}
                </Text>

                {pay.refunds &&
                  pay.refunds.map((ref) => (
                    <View key={ref.id} style={styles.refundBox}>
                      <Text style={styles.refundText}>
                        Refunded {formatINR(ref.amount)} ({ref.status}) — {ref.reason}
                      </Text>
                    </View>
                  ))}

                {canRefund && pay.status === "PAID" && (
                  <Pressable
                    onPress={() =>
                      setRefundTarget({ paymentId: pay.id, amount: pay.amount })
                    }
                    style={styles.refundBtn}
                  >
                    <RotateCcw size={12} color={Colors.rose[600]} />
                    <Text style={styles.refundBtnText}>Process Refund</Text>
                  </Pressable>
                )}
              </View>
            ))
          )}
        </View>

        {/* Immutable Shipping Address Snapshot */}
        {address && (
          <View style={styles.card}>
            <View style={styles.cardHeaderLeft}>
              <MapPin size={16} color={Colors.primary[600]} />
              <Text style={styles.cardTitle}>Delivery Address Snapshot</Text>
            </View>
            <Text style={styles.boldText}>{address.fullName}</Text>
            <Text style={styles.mutedText}>{address.phone}</Text>
            <Text style={styles.bodyText}>{address.addressLine1}</Text>
            {address.addressLine2 ? (
              <Text style={styles.bodyText}>{address.addressLine2}</Text>
            ) : null}
            <Text style={styles.bodyText}>
              {address.city}, {address.state} {address.pincode}
            </Text>
          </View>
        )}

        {/* Shipping & Logistics */}
        {shipments.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeaderLeft}>
              <Truck size={16} color={Colors.primary[600]} />
              <Text style={styles.cardTitle}>Shipping & Tracking</Text>
            </View>
            {shipments.map((s) => (
              <View key={s.id} style={styles.shipmentBox}>
                <Text style={styles.boldText}>
                  {s.courierName || s.provider || "Courier"} · {s.status}
                </Text>
                {s.awbNumber ? (
                  <Text style={styles.mutedText}>AWB: {s.awbNumber}</Text>
                ) : null}
                {s.trackingNumber ? (
                  <Text style={styles.mutedText}>
                    Tracking #: {s.trackingNumber}
                  </Text>
                ) : null}
                {s.trackingUrl ? (
                  <Pressable
                    onPress={() => Linking.openURL(s.trackingUrl!)}
                    style={styles.trackLink}
                  >
                    <ExternalLink size={12} color={Colors.primary[600]} />
                    <Text style={styles.trackLinkText}>Open Tracking Link</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        )}

        {/* Order Status History Timeline */}
        {history.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeaderLeft}>
              <Clock size={16} color={Colors.primary[600]} />
              <Text style={styles.cardTitle}>Status Timeline</Text>
            </View>
            {history.map((h) => (
              <View key={h.id} style={styles.timelineRow}>
                <View style={styles.timelineDot} />
                <View style={styles.flexOne}>
                  <Text style={styles.boldText}>
                    {h.fromStatus ? `${h.fromStatus} → ` : ""}
                    {h.toStatus}
                  </Text>
                  {(h.reason || h.note) && (
                    <Text style={styles.mutedText}>{h.reason || h.note}</Text>
                  )}
                  <Text style={styles.microText}>
                    {new Date(h.createdAt).toLocaleString()}
                    {h.changedByName ? ` · by ${h.changedByName}` : ""}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Reason Modal for Cancel / Reject */}
      <Modal
        visible={!!reasonModalTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setReasonModalTarget(null)}
      >
        <View style={styles.reasonBackdrop}>
          <View style={styles.reasonCard}>
            <Text style={styles.reasonTitle}>
              {reasonModalTarget === "CANCELLED"
                ? "Cancel Order"
                : "Reject Order"}
            </Text>
            <Text style={styles.mutedText}>
              Please enter a reason (required by backend audit trail):
            </Text>
            <TextInput
              value={transitionReason}
              onChangeText={setTransitionReason}
              placeholder="Reason..."
              placeholderTextColor={Colors.slate[400]}
              style={styles.reasonInput}
              multiline
            />
            <View style={styles.reasonActions}>
              <Pressable
                onPress={() => setReasonModalTarget(null)}
                style={styles.reasonCancelBtn}
              >
                <Text style={styles.reasonCancelText}>Back</Text>
              </Pressable>
              <PrimaryButton
                title="Confirm"
                onPress={handleReasonSubmit}
                loading={transitionMutation.isPending}
                style={styles.flexOne}
              />
            </View>
          </View>
        </View>
      </Modal>

      {activeWorkspace?.slug && (
        <PaymentModal
          visible={showPaymentModal}
          onClose={() => setShowPaymentModal(false)}
          workspaceSlug={activeWorkspace.slug}
          orderId={order.id}
          outstandingAmount={outstandingAmount}
        />
      )}

      {activeWorkspace?.slug && refundTarget && (
        <RefundModal
          visible={!!refundTarget}
          onClose={() => setRefundTarget(null)}
          workspaceSlug={activeWorkspace.slug}
          orderId={order.id}
          paymentId={refundTarget.paymentId}
          maxRefundAmount={refundTarget.amount}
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
  backButton: { padding: Spacing.xs, marginRight: Spacing.sm },
  headerTitleCol: { flex: 1 },
  headerTitle: { ...Typography.h3, color: Colors.slate[900] },
  headerSub: { ...Typography.micro, color: Colors.slate[400], marginTop: 1 },
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxxl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  badgeRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  transitionsWrap: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  subSectionLabel: {
    ...Typography.captionBold,
    color: Colors.slate[500],
    marginBottom: Spacing.xs,
  },
  transitionBtnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs + 2,
  },
  transitionBtn: {
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: BorderRadius.md,
  },
  transitionBtnDanger: {
    backgroundColor: Colors.rose[50],
    borderWidth: 1,
    borderColor: Colors.rose[200],
  },
  transitionBtnText: {
    ...Typography.captionBold,
    color: "#ffffff",
  },
  transitionBtnDangerText: {
    color: Colors.rose[600],
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  cardHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: Spacing.sm,
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  chatLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[50],
  },
  chatLinkText: {
    ...Typography.captionBold,
    color: Colors.primary[700],
  },
  customerLinkRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  boldText: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  bodyText: {
    ...Typography.body,
    color: Colors.slate[700],
    marginTop: 2,
  },
  mutedText: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
  },
  microText: {
    ...Typography.micro,
    color: Colors.slate[400],
    marginTop: 2,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  itemName: { ...Typography.bodyBold, color: Colors.slate[900] },
  itemMeta: { ...Typography.caption, color: Colors.slate[500], marginTop: 2 },
  itemTotal: { ...Typography.bodyBold, color: Colors.slate[900] },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.xs + 2,
  },
  priceLabel: { ...Typography.body, color: Colors.slate[600] },
  priceVal: { ...Typography.bodyBold, color: Colors.slate[800] },
  totalDivider: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  totalLabel: { ...Typography.h3, color: Colors.slate[900] },
  totalVal: { ...Typography.h3, color: Colors.primary[700] },
  recordPayBtn: {
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  recordPayText: { ...Typography.captionBold, color: Colors.primary[700] },
  paymentItem: {
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.slate[100],
  },
  paymentTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  refundBox: {
    marginTop: 4,
    padding: Spacing.xs + 2,
    backgroundColor: Colors.rose[50],
    borderRadius: BorderRadius.sm,
  },
  refundText: { ...Typography.micro, color: Colors.rose[700] },
  refundBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
    alignSelf: "flex-start",
  },
  refundBtnText: { ...Typography.captionBold, color: Colors.rose[600] },
  shipmentBox: {
    paddingTop: Spacing.xs,
  },
  trackLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  trackLinkText: { ...Typography.captionBold, color: Colors.primary[600] },
  timelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary[600],
    marginTop: 6,
  },
  reasonBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  reasonCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
  },
  reasonTitle: { ...Typography.h3, color: Colors.slate[900], marginBottom: 4 },
  reasonInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.slate[50],
    padding: Spacing.md,
    height: 80,
    textAlignVertical: "top",
    marginTop: Spacing.sm,
    ...Typography.body,
    color: Colors.slate[900],
  },
  reasonActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
    alignItems: "center",
  },
  reasonCancelBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  reasonCancelText: { ...Typography.bodyBold, color: Colors.slate[600] },
});
