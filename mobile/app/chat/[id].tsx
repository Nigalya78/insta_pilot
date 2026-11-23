import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Send,
  Sparkles,
  Bot,
  UserCheck,
  Languages,
  RotateCw,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { StatusBadge } from "../../src/components/StatusBadge";
import { LoadingState } from "../../src/components/LoadingState";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { conversationsApi } from "../../src/services/api/conversations";
import { MobileMessage } from "../../src/types";

export default function ChatThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const queryClient = useQueryClient();

  const [inputText, setInputText] = useState("");
  const [translatedMessages, setTranslatedMessages] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);

  const flatListRef = useRef<FlatList>(null);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["mobile_chat_thread", activeWorkspace?.slug, id],
    queryFn: () => conversationsApi.getById(activeWorkspace!.slug, id!),
    enabled: !!activeWorkspace?.slug && !!id,
    refetchInterval: 10000, // Poll every 10s for new Instagram DMs
  });

  const conversation = data?.conversation;
  const messages = data?.messages || [];

  // Mutation: Send message
  const sendMutation = useMutation({
    mutationFn: (text: string) =>
      conversationsApi.sendMessage(activeWorkspace!.slug, id!, text),
    onSuccess: () => {
      setInputText("");
      setAiSuggestion(null);
      queryClient.invalidateQueries({
        queryKey: ["mobile_chat_thread", activeWorkspace?.slug, id],
      });
      queryClient.invalidateQueries({
        queryKey: ["mobile_conversations", activeWorkspace?.slug],
      });
    },
    onError: (err: any) => {
      Alert.alert("Failed to send", err.message || "Could not deliver Instagram DM.");
    },
  });

  // Mutation: Switch control mode (Human Takeover / AI Active)
  const modeMutation = useMutation({
    mutationFn: (newMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED") =>
      conversationsApi.setControlMode(activeWorkspace!.slug, id!, newMode),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mobile_chat_thread", activeWorkspace?.slug, id],
      });
      queryClient.invalidateQueries({
        queryKey: ["mobile_conversations", activeWorkspace?.slug],
      });
    },
  });

  // Mutation: Request AI suggestion
  const aiSuggestMutation = useMutation({
    mutationFn: () =>
      conversationsApi.generateAiSuggestion(activeWorkspace!.slug, id!),
    onSuccess: (res) => {
      if (res?.response?.text) {
        setAiSuggestion(res.response.text);
      } else if (res?.blockedReason) {
        Alert.alert("AI Suggestion Blocked", res.blockedReason);
      }
    },
    onError: (err: any) => {
      Alert.alert("AI Error", err.message || "Failed to generate AI response.");
    },
  });

  // Translation handler
  const handleTranslate = async (msg: MobileMessage) => {
    if (translatedMessages[msg.id]) {
      // Toggle off
      const next = { ...translatedMessages };
      delete next[msg.id];
      setTranslatedMessages(next);
      return;
    }

    try {
      setTranslatingId(msg.id);
      const res = await conversationsApi.translate(
        activeWorkspace!.slug,
        msg.content || "",
        msg.direction === "INBOUND" ? "CUSTOMER_TO_SELLER" : "SELLER_TO_CUSTOMER"
      );
      if (res?.translation?.translatedText) {
        setTranslatedMessages((prev) => ({
          ...prev,
          [msg.id]: res.translation.translatedText,
        }));
      }
    } catch (e: any) {
      Alert.alert("Translation Failed", e.message || "Could not translate text.");
    } finally {
      setTranslatingId(null);
    }
  };

  const handleSend = () => {
    if (!inputText.trim()) return;
    sendMutation.mutate(inputText.trim());
  };

  const handleToggleControlMode = () => {
    const current = conversation?.controlMode || "AI_ACTIVE";
    const nextMode = current === "AI_ACTIVE" ? "HUMAN_ACTIVE" : "AI_ACTIVE";
    modeMutation.mutate(nextMode);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>

        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            @{conversation?.participantUsername || "instagram_user"}
          </Text>
          <View style={styles.headerSubtitleRow}>
            {conversation?.controlMode && (
              <StatusBadge status={conversation.controlMode} type="control_mode" />
            )}
            {conversation?.detectedLanguage && (
              <Text style={styles.langTag}>
                🌐 {conversation.detectedLanguage.toUpperCase()}
              </Text>
            )}
          </View>
        </View>

        {/* Takeover Control Toggle Button */}
        <Pressable
          onPress={handleToggleControlMode}
          disabled={modeMutation.isPending}
          style={[
            styles.modeToggle,
            conversation?.controlMode === "HUMAN_ACTIVE"
              ? styles.modeToggleHuman
              : styles.modeToggleAi,
          ]}
        >
          {conversation?.controlMode === "HUMAN_ACTIVE" ? (
            <>
              <UserCheck size={14} color={Colors.primary[700]} />
              <Text style={styles.modeToggleTextHuman}>Human</Text>
            </>
          ) : (
            <>
              <Bot size={14} color={Colors.emerald[700]} />
              <Text style={styles.modeToggleTextAi}>AI</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Suggestion / Takeover Banner */}
      {conversation?.controlMode === "HUMAN_ACTIVE" && (
        <View style={styles.takeoverBanner}>
          <Text style={styles.takeoverText}>
            You have taken over this chat. AI is paused.
          </Text>
          <Pressable
            onPress={() => aiSuggestMutation.mutate()}
            disabled={aiSuggestMutation.isPending}
            style={styles.suggestPill}
          >
            <Sparkles size={14} color="#ffffff" />
            <Text style={styles.suggestPillText}>
              {aiSuggestMutation.isPending ? "Generating..." : "Ask AI Draft"}
            </Text>
          </Pressable>
        </View>
      )}

      {/* AI Suggestion Box */}
      {aiSuggestion && (
        <View style={styles.aiSuggestionBox}>
          <View style={styles.suggestionHeader}>
            <Sparkles size={14} color={Colors.primary[600]} />
            <Text style={styles.suggestionTitle}>AI Draft Suggestion</Text>
          </View>
          <Text style={styles.suggestionContent}>{aiSuggestion}</Text>
          <View style={styles.suggestionActions}>
            <Pressable
              onPress={() => setInputText(aiSuggestion)}
              style={styles.insertBtn}
            >
              <Text style={styles.insertBtnText}>Insert into message</Text>
            </Pressable>
            <Pressable
              onPress={() => setAiSuggestion(null)}
              style={styles.dismissBtn}
            >
              <Text style={styles.dismissBtnText}>Dismiss</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Messages */}
      {isLoading && !isRefetching ? (
        <LoadingState message="Loading conversation..." />
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            const isCustomer = item.senderType === "CUSTOMER";
            const isAi = item.isAiGenerated;
            const isTranslating = translatingId === item.id;
            const translation = translatedMessages[item.id];

            return (
              <View
                style={[
                  styles.bubbleContainer,
                  isCustomer ? styles.bubbleLeft : styles.bubbleRight,
                ]}
              >
                <View
                  style={[
                    styles.bubble,
                    isCustomer ? styles.bubbleCustomer : styles.bubbleAgent,
                    isAi && styles.bubbleAi,
                  ]}
                >
                  {isAi && (
                    <View style={styles.aiTag}>
                      <Bot size={11} color={Colors.primary[700]} />
                      <Text style={styles.aiTagText}>AI Copilot</Text>
                    </View>
                  )}

                  <Text
                    style={[
                      styles.messageText,
                      isCustomer ? styles.messageTextCustomer : styles.messageTextAgent,
                    ]}
                  >
                    {item.content}
                  </Text>

                  {/* Render Translation if active */}
                  {translation && (
                    <View style={styles.translationBox}>
                      <Text style={styles.translationLabel}>Translation:</Text>
                      <Text style={styles.translationText}>{translation}</Text>
                    </View>
                  )}

                  {/* Bubble Footer */}
                  <View style={styles.bubbleFooter}>
                    <Text style={styles.timestamp}>
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>

                    {/* Translate Button */}
                    <Pressable
                      onPress={() => handleTranslate(item)}
                      style={styles.translateBtn}
                      disabled={isTranslating}
                    >
                      {isTranslating ? (
                        <ActivityIndicator size="small" color={Colors.slate[400]} />
                      ) : (
                        <>
                          <Languages size={12} color={Colors.slate[400]} />
                          <Text style={styles.translateText}>
                            {translation ? "Original" : "Translate"}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Composer */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
      >
        <View style={styles.composerContainer}>
          <TextInput
            style={styles.input}
            placeholder="Type a direct message to customer..."
            placeholderTextColor={Colors.slate[400]}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={1000}
          />
          <Pressable
            onPress={handleSend}
            disabled={!inputText.trim() || sendMutation.isPending}
            style={[
              styles.sendButton,
              (!inputText.trim() || sendMutation.isPending) && styles.sendButtonDisabled,
            ]}
          >
            {sendMutation.isPending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Send size={18} color="#ffffff" />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    ...Typography.bodyBold,
    color: Colors.slate[900],
  },
  headerSubtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  langTag: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontWeight: "600",
  },
  modeToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  modeToggleHuman: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[300],
  },
  modeToggleAi: {
    backgroundColor: Colors.emerald[50],
    borderColor: Colors.emerald[300],
  },
  modeToggleTextHuman: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "700",
  },
  modeToggleTextAi: {
    ...Typography.micro,
    color: Colors.emerald[700],
    fontWeight: "700",
  },
  takeoverBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.amber[50],
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.amber[200],
  },
  takeoverText: {
    ...Typography.micro,
    color: Colors.amber[800],
    flex: 1,
  },
  suggestPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  suggestPillText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
  aiSuggestionBox: {
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    borderRadius: BorderRadius.md,
    margin: Spacing.md,
    padding: Spacing.md,
  },
  suggestionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  suggestionTitle: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "700",
  },
  suggestionContent: {
    ...Typography.body,
    color: Colors.slate[800],
    marginBottom: Spacing.sm,
  },
  suggestionActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  insertBtn: {
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
  },
  insertBtnText: {
    ...Typography.micro,
    color: "#ffffff",
    fontWeight: "700",
  },
  dismissBtn: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  dismissBtnText: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  messagesList: {
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  bubbleContainer: {
    marginBottom: Spacing.md,
    flexDirection: "row",
  },
  bubbleLeft: {
    justifyContent: "flex-start",
  },
  bubbleRight: {
    justifyContent: "flex-end",
  },
  bubble: {
    maxWidth: "80%",
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  bubbleCustomer: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 2,
  },
  bubbleAgent: {
    backgroundColor: Colors.primary[600],
    borderBottomRightRadius: 2,
  },
  bubbleAi: {
    backgroundColor: Colors.primary[700],
  },
  aiTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[100],
    alignSelf: "flex-start",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
    marginBottom: 4,
  },
  aiTagText: {
    fontSize: 10,
    color: Colors.primary[800],
    fontWeight: "700",
  },
  messageText: {
    ...Typography.body,
    lineHeight: 20,
  },
  messageTextCustomer: {
    color: Colors.slate[900],
  },
  messageTextAgent: {
    color: "#ffffff",
  },
  translationBox: {
    marginTop: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  translationLabel: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontStyle: "italic",
  },
  translationText: {
    ...Typography.body,
    color: Colors.primary[800],
    marginTop: 2,
  },
  bubbleFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
    gap: Spacing.sm,
  },
  timestamp: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontSize: 10,
  },
  translateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  translateText: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontSize: 10,
  },
  composerContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: Spacing.sm,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.slate[100],
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    maxHeight: 100,
    ...Typography.body,
    color: Colors.slate[900],
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    backgroundColor: Colors.slate[300],
  },
});

