import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import {
  X,
  User,
  Phone,
  Mail,
  ShoppingBag,
  FileText,
  ChevronRight,
  UserCheck,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { MobileConversation } from "../types";
import { StatusBadge } from "./StatusBadge";

interface CustomerContextModalProps {
  visible: boolean;
  onClose: () => void;
  conversation: MobileConversation | null | undefined;
}

export function CustomerContextModal({
  visible,
  onClose,
  conversation,
}: CustomerContextModalProps) {
  if (!conversation) return null;

  const customer = conversation.customer;
  const recentOrders = customer?.orders || [];
  const displayName =
    customer?.name ||
    conversation.participantName ||
    (conversation.participantUsername
      ? `@${conversation.participantUsername}`
      : "Instagram Customer");

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <User size={18} color={Colors.primary[600]} />
              <Text style={styles.sheetTitle}>Customer & Order Context</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.slate[600]} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Customer Profile Card */}
            <View style={styles.card}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {displayName.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.profileInfo}>
                  <Text style={styles.customerName}>{displayName}</Text>
                  {conversation.participantUsername ? (
                    <Text style={styles.username}>
                      @{conversation.participantUsername}
                    </Text>
                  ) : null}
                </View>
              </View>

              {customer?.phone ? (
                <View style={styles.metaRow}>
                  <Phone size={14} color={Colors.slate[400]} />
                  <Text style={styles.metaText}>{customer.phone}</Text>
                </View>
              ) : null}

              {customer?.email ? (
                <View style={styles.metaRow}>
                  <Mail size={14} color={Colors.slate[400]} />
                  <Text style={styles.metaText}>{customer.email}</Text>
                </View>
              ) : null}

              {conversation.assignedUser ? (
                <View style={styles.metaRow}>
                  <UserCheck size={14} color={Colors.primary[600]} />
                  <Text style={styles.metaText}>
                    Assigned to {conversation.assignedUser.name}
                  </Text>
                </View>
              ) : null}

              {customer?.notes ? (
                <View style={styles.notesBox}>
                  <View style={styles.notesHeader}>
                    <FileText size={12} color={Colors.slate[500]} />
                    <Text style={styles.notesLabel}>Notes</Text>
                  </View>
                  <Text style={styles.notesText}>{customer.notes}</Text>
                </View>
              ) : null}
            </View>

            {/* Recent Orders Section */}
            <View style={styles.sectionHeader}>
              <ShoppingBag size={16} color={Colors.slate[700]} />
              <Text style={styles.sectionTitle}>
                Recent Orders ({recentOrders.length})
              </Text>
            </View>

            {recentOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  No orders linked to this customer yet.
                </Text>
              </View>
            ) : (
              recentOrders.map((order) => (
                <Pressable
                  key={order.id}
                  onPress={() => {
                    onClose();
                    router.push(`/order/${order.id}` as any);
                  }}
                  style={({ pressed }) => [
                    styles.orderCard,
                    pressed && styles.orderCardPressed,
                  ]}
                >
                  <View style={styles.orderLeft}>
                    <Text style={styles.orderNumber}>{order.orderNumber}</Text>
                    <Text style={styles.orderDate}>
                      {new Date(order.createdAt).toLocaleDateString()}
                    </Text>
                  </View>
                  <View style={styles.orderRight}>
                    <Text style={styles.orderAmount}>
                      ₹{parseFloat(order.totalAmount || "0").toLocaleString("en-IN")}
                    </Text>
                    <StatusBadge status={order.orderStatus} type="order" />
                  </View>
                  <ChevronRight size={16} color={Colors.slate[400]} />
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    maxHeight: "82%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.card,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sheetTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sheetTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
  },
  closeBtn: {
    padding: Spacing.xs,
  },
  sheetContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  avatarText: {
    ...Typography.h3,
    color: Colors.primary[700],
  },
  profileInfo: {
    flex: 1,
  },
  customerName: {
    ...Typography.h3,
    color: Colors.slate[900],
  },
  username: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs + 2,
  },
  metaText: {
    ...Typography.body,
    color: Colors.slate[700],
  },
  notesBox: {
    marginTop: Spacing.md,
    padding: Spacing.sm + 2,
    backgroundColor: Colors.slate[50],
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  notesHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  notesLabel: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontWeight: "700",
    textTransform: "uppercase",
  },
  notesText: {
    ...Typography.caption,
    color: Colors.slate[700],
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs + 2,
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[800],
  },
  emptyCard: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
  },
  emptyText: {
    ...Typography.caption,
    color: Colors.slate[500],
  },
  orderCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  orderCardPressed: {
    backgroundColor: Colors.slate[50],
  },
  orderLeft: {
    flex: 1,
  },
  orderNumber: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  orderDate: {
    ...Typography.caption,
    color: Colors.slate[400],
    marginTop: 2,
  },
  orderRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  orderAmount: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
});
