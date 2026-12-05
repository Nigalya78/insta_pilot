import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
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
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Send,
  Sparkles,
  Bot,
  UserCheck,
  PauseCircle,
  Languages,
  User,
  Paperclip,
  AlertCircle,
  RefreshCw,
} from "lucide-react-native";
import { Colors, Spacing, Typography, BorderRadius } from "../../src/theme";
import { StatusBadge } from "../../src/components/StatusBadge";
import { LoadingState } from "../../src/components/LoadingState";
import { CustomerContextModal } from "../../src/components/CustomerContextModal";
import { useWorkspaceStore } from "../../src/stores/workspace-store";
import { conversationsApi } from "../../src/services/api/conversations";
import { ApiError } from "../../src/services/api/client";
import {
  useConversationThread,
  useMarkConversationRead,
  deduplicateAndSortMessages,
} from "../../src/hooks/use-conversations";
import { MobileMessage } from "../../src/types";

const MAX_DM_LENGTH = 1000;

interface TranslationState {
  translatedText: string;
  sourceLanguage?: string;
}

export default function ChatThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const activeWorkspace = useWorkspaceStore((s) => s.activeWorkspace);
  const queryClient = useQueryClient();

  const [inputText, setInputText] = useState("");
  const [translatedMessages, setTranslatedMessages] = useState<
    Record<string, TranslationState>
  >({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [showContextModal, setShowContextModal] = useState(false);
  const [extraMessages, setExtraMessages] = useState<MobileMessage[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [extraCursor, setExtraCursor] = useState<string | undefined>(undefined);

  const flatListRef = useRef<FlatList<MobileMessage>>(null);
  const hasAutoScrolledRef = useRef(false);
  const lastMessageCountRef = useRef(0);
  const pendingIdempotencyRef = useRef<string | null>(null);

  const { data, isLoading, isError, error, refetch, isRefetching } =
    useConversationThread(activeWorkspace?.slug, id);

  const markReadMutation = useMarkConversationRead(activeWorkspace?.slug, id);

  const conversation = data?.conversation;

  const messages = useMemo(() => {
    const base = data?.messages || [];
    return deduplicateAndSortMessages([...base, ...extraMessages]);
  }, [data?.messages, extraMessages]);

  const effectiveNextCursor = extraCursor ?? data?.nextMessageCursor;

  // Mark conversation as read when opened with unread messages
  useEffect(() => {
    if (conversation && conversation.unreadCount > 0 && !markReadMutation.isPending) {
      markReadMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id, conversation?.unreadCount]);

  // Auto-scroll to latest only on initial load or when new messages arrive
  useEffect(() => {
    if (messages.length === 0) return;
    if (!hasAutoScrolledRef.current || messages.length > lastMessageCountRef.current) {
      hasAutoScrolledRef.current = true;
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: messages.length > lastMessageCountRef.current });
      }, 60);
    }
    lastMessageCountRef.current = messages.length;
  }, [messages.length]);

  const handleLoadMoreMessages = async () => {
    if (!activeWorkspace?.slug || !id || !effectiveNextCursor || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const nextPage = await conversationsApi.getById(activeWorkspace.slug, id, {
        limit: 50,
        cursor: effectiveNextCursor,
      });
      if (nextPage.messages?.length) {
        setExtraMessages((prev) => [...prev, ...nextPage.messages]);
      }
      setExtraCursor(nextPage.nextMessageCursor);
    } catch (err) {
      Alert.alert(
        "Failed to Load History",
        err instanceof Error ? err.message : "Could not load additional messages."
      );
    } finally {
      setLoadingMore(false);
    }
  };

  // Mutation: Send outbound message via backend with idempotency & timeout reconciliation
  const sendMutation = useMutation({
    mutationFn: ({ text, idempotencyKey }: { text: string; idempotencyKey: string }) =>
      conversationsApi.sendMessage(activeWorkspace!.slug, id!, text, idempotencyKey),
    onSuccess: () => {
      pendingIdempotencyRef.current = null;
      setInputText("");
      setAiSuggestion(null);
      queryClient.invalidateQueries({
        queryKey: ["mobile_chat_thread", activeWorkspace?.slug, id],
      });
      queryClient.invalidateQueries({
        queryKey: ["inbox_conversations", activeWorkspace?.slug],
      });
    },
    onError: async (err: unknown) => {
      const isTimeoutOrNetwork = err instanceof ApiError && err.status === 0;
      if (isTimeoutOrNetwork) {
        // Reconcile with backend before allowing blind resend
        await refetch();
        Alert.alert(
          "Delivery Status Uncertain",
          "The request timed out. We refreshed the conversation so you can verify whether the message was sent before retrying."
        );
        return;
      }
      pendingIdempotencyRef.current = null;
      const msg =
        err instanceof Error ? err.message : "Could not deliver Instagram DM.";
      Alert.alert("Failed to Send", msg);
    },
  });

  // Mutation: Switch control mode (Human Takeover / Return to AI / Pause)
  const modeMutation = useMutation({
    mutationFn: async (newMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED") => {
      if (newMode === "HUMAN_ACTIVE") {
        return conversationsApi.takeover(activeWorkspace!.slug, id!);
      }
      return conversationsApi.setControlMode(activeWorkspace!.slug, id!, newMode);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mobile_chat_thread", activeWorkspace?.slug, id],
      });
      queryClient.invalidateQueries({
        queryKey: ["inbox_conversations", activeWorkspace?.slug],
      });
    },
    onError: (err: unknown) => {
      refetch();
      Alert.alert(
        "Mode Change Failed",
        err instanceof Error
          ? err.message
          : "Could not update conversation mode. Refreshing latest state."
      );
    },
  });

  // Mutation: Request AI draft suggestion (never auto-sends)
  const aiSuggestMutation = useMutation({
    mutationFn: () =>
      conversationsApi.generateAiSuggestion(activeWorkspace!.slug, id!),
    onSuccess: (res) => {
      if (res?.response?.text) {
        setAiSuggestion(res.response.text);
      } else if (res?.blockedReason) {
        Alert.alert("AI Draft Unavailable", res.blockedReason);
      } else if (res?.error) {
        Alert.alert("AI Draft Failed", res.error);
      }
    },
    onError: (err: unknown) => {
      Alert.alert(
        "AI Error",
        err instanceof Error ? err.message : "Failed to generate AI response."
      );
    },
  });

  // Translation handler (preserves original message, allows toggling off)
  const handleTranslate = async (msg: MobileMessage) => {
    if (translatedMessages[msg.id]) {
      setTranslatedMessages((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
      return;
    }

    if (!msg.content?.trim()) return;

    try {
      setTranslatingId(msg.id);
      const res = await conversationsApi.translate(
        activeWorkspace!.slug,
        msg.content,
        msg.direction === "INBOUND" ? "CUSTOMER_TO_SELLER" : "SELLER_TO_CUSTOMER",
        msg.direction === "INBOUND" ? "en" : conversation?.detectedLanguage || "hi",
        conversation?.detectedLanguage || undefined
      );

      if (res?.translatedText) {
        setTranslatedMessages((prev) => ({
          ...prev,
          [msg.id]: {
            translatedText: res.translatedText,
            sourceLanguage: res.sourceLanguage,
          },
        }));
      } else {
        Alert.alert("Translation Unavailable", "No translation returned for this message.");
      }
    } catch (e: unknown) {
      Alert.alert(
        "Translation Failed",
        e instanceof Error ? e.message : "Could not translate message."
      );
    } finally {
      setTranslatingId(null);
    }
  };

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      Alert.alert("Empty Message", "Please enter a message before sending.");
      return;
    }
    if (trimmed.length > MAX_DM_LENGTH) {
      Alert.alert(
        "Message Too Long",
        `Instagram DMs are limited to ${MAX_DM_LENGTH} characters.`
      );
      return;
    }
    if (!pendingIdempotencyRef.current) {
      pendingIdempotencyRef.current = `mobile_${Date.now()}_${Math.random()
        .toString(36)
        .substring(2, 8)}`;
    }
    sendMutation.mutate({
      text: trimmed,
      idempotencyKey: pendingIdempotencyRef.current,
    });
  };

  const confirmModeChange = (
    targetMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED",
    title: string,
    message: string
  ) => {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Confirm",
        onPress: () => modeMutation.mutate(targetMode),
      },
    ]);
  };

  const handleControlAction = () => {
    const current = conversation?.controlMode || "AI_ACTIVE";
    if (current === "AI_ACTIVE") {
      confirmModeChange(
        "HUMAN_ACTIVE",
        "Take Over Conversation?",
        "AI auto-replies will stop immediately so you can handle this customer manually."
      );
    } else {
      confirmModeChange(
        "AI_ACTIVE",
        "Return to AI Mode?",
        "The AI Copilot will resume assisting with customer replies in this conversation."
      );
    }
  };

  const handlePauseToggle = () => {
    const current = conversation?.controlMode || "AI_ACTIVE";
    if (current === "PAUSED") {
      confirmModeChange(
        "HUMAN_ACTIVE",
        "Resume in Human Mode?",
        "Conversation will switch from Paused to Human Active."
      );
    } else {
      confirmModeChange(
        "PAUSED",
        "Pause Conversation?",
        "Both AI responses and automated flows will be paused for this thread."
      );
    }
  };

  const renderMessageItem = useCallback(
    ({ item }: { item: MobileMessage }) => {
      const isCustomer =
        item.direction === "INBOUND" || item.senderType === "CUSTOMER";
      const isAi = item.isAiGenerated || item.senderType === "BOT";
      const isTranslating = translatingId === item.id;
      const translation = translatedMessages[item.id];
      const isImage = item.messageType === "IMAGE" && !!item.mediaUrl;
      const isUnsupportedAttachment =
        item.messageType !== "TEXT" && !isImage;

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

            {isImage && item.mediaUrl ? (
              <Image
                source={{ uri: item.mediaUrl }}
                style={styles.mediaImage}
                resizeMode="cover"
              />
            ) : null}

            {isUnsupportedAttachment ? (
              <View style={styles.attachmentChip}>
                <Paperclip size={13} color={isCustomer ? Colors.slate[600] : "#e0e7ff"} />
                <Text
                  style={[
                    styles.attachmentText,
                    !isCustomer && styles.attachmentTextOutbound,
                  ]}
                >
                  {item.messageType} attachment (unsupported preview)
                </Text>
              </View>
            ) : null}

            {item.content ? (
              <Text
                style={[
                  styles.messageText,
                  isCustomer ? styles.messageTextCustomer : styles.messageTextAgent,
                ]}
              >
                {item.content}
              </Text>
            ) : null}

            {/* Translated Content (original preserved above) */}
            {translation && (
              <View style={styles.translationBox}>
                <Text style={styles.translationLabel}>
                  Translated
                  {translation.sourceLanguage && translation.sourceLanguage !== "auto"
                    ? ` from ${translation.sourceLanguage.toUpperCase()}`
                    : ""}
                  :
                </Text>
                <Text
                  style={[
                    styles.translationText,
                    !isCustomer && styles.translationTextOutbound,
                  ]}
                >
                  {translation.translatedText}
                </Text>
              </View>
            )}

            {/* Bubble Footer */}
            <View style={styles.bubbleFooter}>
              <Text
                style={[
                  styles.timestamp,
                  !isCustomer && styles.timestampOutbound,
                ]}
              >
                {new Date(item.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {!isCustomer && item.status ? ` · ${item.status.toLowerCase()}` : ""}
              </Text>

              {isCustomer && item.content ? (
                <Pressable
                  onPress={() => handleTranslate(item)}
                  style={styles.translateBtn}
                  disabled={isTranslating}
                >
                  {isTranslating ? (
                    <ActivityIndicator size="small" color={Colors.slate[400]} />
                  ) : (
                    <>
                      <Languages size={12} color={Colors.slate[500]} />
                      <Text style={styles.translateText}>
                        {translation ? "Hide" : "Translate"}
                      </Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translatingId, translatedMessages, conversation?.detectedLanguage]
  );

  const headerDisplayName =
    conversation?.customer?.name ||
    conversation?.participantName ||
    (conversation?.participantUsername
      ? `@${conversation.participantUsername}`
      : "Instagram Chat");

  const isHumanMode = conversation?.controlMode === "HUMAN_ACTIVE";
  const isPausedMode = conversation?.controlMode === "PAUSED";
  const isAiMode = conversation?.controlMode === "AI_ACTIVE";

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={22} color={Colors.slate[800]} />
        </Pressable>

        <Pressable
          onPress={() => setShowContextModal(true)}
          style={styles.headerInfo}
        >
          <Text style={styles.headerTitle} numberOfLines={1}>
            {headerDisplayName}
          </Text>
          <View style={styles.headerSubtitleRow}>
            {conversation?.controlMode && (
              <StatusBadge status={conversation.controlMode} type="control_mode" />
            )}
            {conversation?.detectedLanguage && (
              <Text style={styles.langTag}>
                {conversation.detectedLanguage.toUpperCase()}
              </Text>
            )}
            {conversation?.assignedUser?.name && (
              <Text style={styles.agentTag} numberOfLines={1}>
                · {conversation.assignedUser.name.split(" ")[0]}
              </Text>
            )}
          </View>
        </Pressable>

        <Pressable
          onPress={() => setShowContextModal(true)}
          style={styles.contextButton}
          accessibilityLabel="View customer and order context"
        >
          <User size={18} color={Colors.slate[700]} />
        </Pressable>
      </View>

      {/* Control Mode & AI Draft Action Bar */}
      {conversation && (
        <View style={styles.controlBar}>
          <View style={styles.controlActionsLeft}>
            <Pressable
              onPress={handleControlAction}
              disabled={modeMutation.isPending}
              style={[
                styles.modeBtn,
                isHumanMode ? styles.modeBtnReturnAi : styles.modeBtnTakeover,
              ]}
            >
              {isHumanMode ? (
                <>
                  <Bot size={13} color={Colors.emerald[700]} />
                  <Text style={styles.modeBtnReturnAiText}>Return to AI</Text>
                </>
              ) : (
                <>
                  <UserCheck size={13} color={Colors.primary[700]} />
                  <Text style={styles.modeBtnTakeoverText}>Take Over</Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={handlePauseToggle}
              disabled={modeMutation.isPending}
              style={[styles.pauseBtn, isPausedMode && styles.pauseBtnActive]}
            >
              <PauseCircle
                size={13}
                color={isPausedMode ? Colors.amber[700] : Colors.slate[600]}
              />
              <Text
                style={[
                  styles.pauseBtnText,
                  isPausedMode && styles.pauseBtnTextActive,
                ]}
              >
                {isPausedMode ? "Paused" : "Pause"}
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              if (!isAiMode) {
                Alert.alert(
                  "AI Draft Paused",
                  `AI generation is disabled while conversation mode is ${conversation.controlMode}. Switch back to AI Active mode to generate a draft.`
                );
                return;
              }
              aiSuggestMutation.mutate();
            }}
            disabled={aiSuggestMutation.isPending}
            style={[styles.suggestPill, !isAiMode && styles.suggestPillMuted]}
          >
            <Sparkles size={13} color="#ffffff" />
            <Text style={styles.suggestPillText}>
              {aiSuggestMutation.isPending ? "Drafting..." : "Ask AI Draft"}
            </Text>
          </Pressable>
        </View>
      )}

      {/* AI Suggestion Preview Box (Seller reviews & edits before sending) */}
      {aiSuggestion && (
        <View style={styles.aiSuggestionBox}>
          <View style={styles.suggestionHeader}>
            <Sparkles size={14} color={Colors.primary[600]} />
            <Text style={styles.suggestionTitle}>
              AI Draft (review & edit before sending)
            </Text>
          </View>
          <Text style={styles.suggestionContent}>{aiSuggestion}</Text>
          <View style={styles.suggestionActions}>
            <Pressable
              onPress={() => {
                setInputText(aiSuggestion);
                setAiSuggestion(null);
              }}
              style={styles.insertBtn}
            >
              <Text style={styles.insertBtnText}>Use & Edit Draft</Text>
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

      {/* Messages + Composer */}
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      >
        {isLoading && !isRefetching ? (
          <LoadingState message="Loading conversation..." />
        ) : isError && messages.length === 0 ? (
          <View style={styles.errorState}>
            <AlertCircle size={32} color={Colors.rose[500]} />
            <Text style={styles.errorTitle}>Could not load conversation</Text>
            <Text style={styles.errorSubtitle}>
              {error instanceof Error ? error.message : "Please try again."}
            </Text>
            <Pressable onPress={() => refetch()} style={styles.retryBtn}>
              <RefreshCw size={15} color="#ffffff" />
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            initialNumToRender={20}
            maxToRenderPerBatch={15}
            windowSize={9}
            ListFooterComponent={
              effectiveNextCursor ? (
                <Pressable
                  onPress={handleLoadMoreMessages}
                  disabled={loadingMore}
                  style={styles.loadMoreBtn}
                >
                  {loadingMore ? (
                    <ActivityIndicator size="small" color={Colors.primary[600]} />
                  ) : (
                    <Text style={styles.loadMoreText}>Load more messages</Text>
                  )}
                </Pressable>
              ) : undefined
            }
            renderItem={renderMessageItem}
          />
        )}

        {/* Composer */}
        <View style={styles.composerWrapper}>
          {inputText.length > 800 && (
            <Text
              style={[
                styles.charCounter,
                inputText.length >= MAX_DM_LENGTH && styles.charCounterLimit,
              ]}
            >
              {inputText.length} / {MAX_DM_LENGTH}
            </Text>
          )}
          <View style={styles.composerContainer}>
            <TextInput
              style={styles.input}
              placeholder="Reply to Instagram DM..."
              placeholderTextColor={Colors.slate[400]}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={MAX_DM_LENGTH}
            />
            <Pressable
              onPress={handleSend}
              disabled={!inputText.trim() || sendMutation.isPending}
              style={[
                styles.sendButton,
                (!inputText.trim() || sendMutation.isPending) &&
                  styles.sendButtonDisabled,
              ]}
            >
              {sendMutation.isPending ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Send size={18} color="#ffffff" />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Customer & Order Context Modal */}
      <CustomerContextModal
        visible={showContextModal}
        onClose={() => setShowContextModal(false)}
        conversation={conversation}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flexOne: {
    flex: 1,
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
    gap: Spacing.xs,
    marginTop: 2,
  },
  langTag: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontWeight: "600",
  },
  agentTag: {
    ...Typography.micro,
    color: Colors.slate[500],
  },
  contextButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.slate[100],
  },
  controlBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    backgroundColor: Colors.slate[50],
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  controlActionsLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs + 2,
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  modeBtnTakeover: {
    backgroundColor: Colors.primary[50],
    borderColor: Colors.primary[200],
  },
  modeBtnReturnAi: {
    backgroundColor: Colors.emerald[50],
    borderColor: Colors.emerald[300],
  },
  modeBtnTakeoverText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.primary[700],
  },
  modeBtnReturnAiText: {
    ...Typography.micro,
    fontWeight: "700",
    color: Colors.emerald[700],
  },
  pauseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pauseBtnActive: {
    backgroundColor: Colors.amber[50],
    borderColor: Colors.amber[200],
  },
  pauseBtnText: {
    ...Typography.micro,
    fontWeight: "600",
    color: Colors.slate[600],
  },
  pauseBtnTextActive: {
    color: Colors.amber[700],
  },
  suggestPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  suggestPillMuted: {
    backgroundColor: Colors.slate[400],
  },
  suggestPillText: {
    ...Typography.micro,
    fontWeight: "700",
    color: "#ffffff",
  },
  aiSuggestionBox: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    backgroundColor: Colors.primary[50],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.primary[200],
  },
  suggestionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  suggestionTitle: {
    ...Typography.captionBold,
    color: Colors.primary[700],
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
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  insertBtnText: {
    ...Typography.captionBold,
    color: "#ffffff",
  },
  dismissBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dismissBtnText: {
    ...Typography.captionBold,
    color: Colors.slate[600],
  },
  messagesList: {
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  bubbleContainer: {
    marginBottom: Spacing.sm + 2,
    flexDirection: "row",
  },
  bubbleLeft: {
    justifyContent: "flex-start",
  },
  bubbleRight: {
    justifyContent: "flex-end",
  },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.lg,
  },
  bubbleCustomer: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 4,
  },
  bubbleAgent: {
    backgroundColor: Colors.primary[600],
    borderBottomRightRadius: 4,
  },
  bubbleAi: {
    backgroundColor: Colors.indigo[700],
  },
  aiTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.primary[100],
    alignSelf: "flex-start",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    marginBottom: 4,
  },
  aiTagText: {
    ...Typography.micro,
    color: Colors.primary[700],
    fontWeight: "700",
  },
  mediaImage: {
    width: 210,
    height: 160,
    borderRadius: BorderRadius.md,
    marginBottom: 6,
  },
  attachmentChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 4,
  },
  attachmentText: {
    ...Typography.caption,
    color: Colors.slate[600],
    fontStyle: "italic",
  },
  attachmentTextOutbound: {
    color: "#e0e7ff",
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
    marginTop: Spacing.xs + 2,
    paddingTop: Spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: "rgba(148, 163, 184, 0.3)",
  },
  translationLabel: {
    ...Typography.micro,
    color: Colors.slate[400],
    fontWeight: "700",
    marginBottom: 2,
  },
  translationText: {
    ...Typography.caption,
    color: Colors.slate[700],
  },
  translationTextOutbound: {
    color: "#e0e7ff",
  },
  bubbleFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    gap: Spacing.sm,
  },
  timestamp: {
    ...Typography.micro,
    color: Colors.slate[400],
  },
  timestampOutbound: {
    color: "rgba(255, 255, 255, 0.75)",
  },
  translateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  translateText: {
    ...Typography.micro,
    color: Colors.slate[500],
    fontWeight: "600",
  },
  loadMoreBtn: {
    alignSelf: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.sm,
  },
  loadMoreText: {
    ...Typography.captionBold,
    color: Colors.primary[600],
  },
  errorState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xxl,
  },
  errorTitle: {
    ...Typography.h3,
    color: Colors.slate[900],
    marginTop: Spacing.sm,
  },
  errorSubtitle: {
    ...Typography.body,
    color: Colors.slate[500],
    textAlign: "center",
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary[600],
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  retryBtnText: {
    ...Typography.bodyBold,
    color: "#ffffff",
  },
  composerWrapper: {
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  charCounter: {
    ...Typography.micro,
    color: Colors.slate[400],
    textAlign: "right",
    marginBottom: 2,
  },
  charCounterLimit: {
    color: Colors.rose[600],
    fontWeight: "700",
  },
  composerContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.slate[50],
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    ...Typography.body,
    color: Colors.slate[900],
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    backgroundColor: Colors.slate[300],
  },
});
