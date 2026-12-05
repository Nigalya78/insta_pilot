import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { UserCheck } from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { MobileConversation } from "../types";
import { StatusBadge } from "./StatusBadge";

interface ConversationCardProps {
  conversation: MobileConversation;
  onPress: () => void;
}

function formatConversationTime(isoDate?: string): string {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getMessagePreview(conversation: MobileConversation): string {
  const last = conversation.lastMessage;
  if (!last) return "No message history";
  if (last.content && last.content.trim().length > 0) {
    const prefix = last.direction === "OUTBOUND" ? "You: " : "";
    return `${prefix}${last.content.trim()}`;
  }
  if (last.messageType && last.messageType !== "TEXT") {
    return `[${last.messageType.toLowerCase()} attachment]`;
  }
  return "No message history";
}

export const ConversationCard = React.memo(function ConversationCard({
  conversation,
  onPress,
}: ConversationCardProps) {
  const primaryName =
    conversation.customer?.name ||
    conversation.participantName ||
    (conversation.participantUsername ? `@${conversation.participantUsername}` : null) ||
    (conversation.participantId ? `User ${conversation.participantId.slice(0, 6)}` : "Customer");

  const handleLabel =
    conversation.participantUsername &&
    primaryName !== `@${conversation.participantUsername}`
      ? `@${conversation.participantUsername}`
      : null;

  const timeFormatted = formatConversationTime(conversation.lastMessageAt);
  const previewText = getMessagePreview(conversation);
  const hasUnread = conversation.unreadCount > 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        hasUnread && styles.cardUnread,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.avatar, hasUnread && styles.avatarUnread]}>
        <Text style={[styles.avatarText, hasUnread && styles.avatarTextUnread]}>
          {primaryName.charAt(0).toUpperCase()}
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.nameGroup}>
            <Text
              style={[styles.name, hasUnread && styles.nameUnread]}
              numberOfLines={1}
            >
              {primaryName}
            </Text>
            {handleLabel ? (
              <Text style={styles.handle} numberOfLines={1}>
                {handleLabel}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.time, hasUnread && styles.timeUnread]}>{timeFormatted}</Text>
        </View>

        <Text
          style={[styles.preview, hasUnread && styles.previewUnread]}
          numberOfLines={1}
        >
          {previewText}
        </Text>

        <View style={styles.bottomRow}>
          <View style={styles.badgeGroup}>
            <StatusBadge status={conversation.controlMode} type="control_mode" />
            {conversation.detectedLanguage ? (
              <StatusBadge status={conversation.detectedLanguage} type="language" />
            ) : null}
            {conversation.assignedUser?.name ? (
              <View style={styles.assignedPill}>
                <UserCheck size={10} color={Colors.slate[600]} />
                <Text style={styles.assignedText} numberOfLines={1}>
                  {conversation.assignedUser.name.split(" ")[0]}
                </Text>
              </View>
            ) : null}
          </View>

          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>
                {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    padding: Spacing.md,
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
    alignItems: "center",
  },
  cardUnread: {
    borderColor: Colors.primary[200],
    backgroundColor: "#fafbff",
  },
  pressed: {
    backgroundColor: Colors.slate[50],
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
  avatarUnread: {
    backgroundColor: Colors.primary[600],
  },
  avatarText: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  avatarTextUnread: {
    color: "#ffffff",
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  nameGroup: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: Spacing.sm,
    gap: 6,
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
    flexShrink: 1,
  },
  nameUnread: {
    color: Colors.slate[950],
  },
  handle: {
    ...Typography.caption,
    color: Colors.slate[400],
    flexShrink: 1,
  },
  time: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  timeUnread: {
    color: Colors.primary[600],
    fontWeight: "700",
  },
  preview: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 3,
    marginBottom: Spacing.xs + 2,
  },
  previewUnread: {
    color: Colors.slate[800],
    fontWeight: "500",
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badgeGroup: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.xs,
    flex: 1,
  },
  assignedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  assignedText: {
    ...Typography.micro,
    color: Colors.slate[600],
    maxWidth: 72,
  },
  unreadBadge: {
    backgroundColor: Colors.primary[600],
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    marginLeft: Spacing.xs,
  },
  unreadText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
});
