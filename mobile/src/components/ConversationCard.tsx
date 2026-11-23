import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../theme";
import { MobileConversation } from "../types";
import { StatusBadge } from "./StatusBadge";

interface ConversationCardProps {
  conversation: MobileConversation;
  onPress: () => void;
}

export function ConversationCard({ conversation, onPress }: ConversationCardProps) {
  const displayName =
    conversation.participantUsername ||
    conversation.participantName ||
    (conversation.participantId ? `User ${conversation.participantId.slice(0, 6)}` : "Customer");

  const timeFormatted = conversation.lastMessageAt
    ? new Date(conversation.lastMessageAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.time}>{timeFormatted}</Text>
        </View>

        <Text style={styles.preview} numberOfLines={1}>
          {conversation.lastMessage?.content || "No message history"}
        </Text>

        <View style={styles.bottomRow}>
          <View style={styles.badgeGroup}>
            <StatusBadge status={conversation.controlMode} type="control_mode" />
            {conversation.detectedLanguage ? (
              <StatusBadge status={conversation.detectedLanguage} type="language" />
            ) : null}
          </View>

          {conversation.unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{conversation.unreadCount}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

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
  avatarText: {
    ...Typography.bodyBold,
    color: Colors.primary[700],
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  name: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
    flex: 1,
    marginRight: Spacing.sm,
  },
  time: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  preview: {
    ...Typography.caption,
    color: Colors.slate[500],
    marginTop: 2,
    marginBottom: Spacing.xs,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  badgeGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  unreadBadge: {
    backgroundColor: Colors.primary[600],
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  unreadText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
});

