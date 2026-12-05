/**
 * Mobile Instagram Conversations API Endpoints
 */

import { apiClient } from "./client";
import { MobileConversation, MobileMessage } from "../../types";

export interface ConversationListParams {
  status?: string;
  controlMode?: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED";
  unreadOnly?: boolean;
  assignedToMe?: boolean;
  search?: string;
  limit?: number;
  cursor?: string;
}

export interface ConversationListResponse {
  conversations: MobileConversation[];
  nextCursor?: string;
}

export interface ConversationDetailResponse {
  conversation: MobileConversation;
  messages: MobileMessage[];
  nextMessageCursor?: string;
}

export interface TranslateResponse {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  confidence?: number;
}

export interface AISuggestResponse {
  status: "SUCCESS" | "BLOCKED" | "FAILED" | string;
  blockedReason?: string;
  error?: string;
  response?: {
    text?: string;
    responseType?: string;
    handoffReason?: string;
  };
}

export const conversationsApi = {
  list: (slug: string, options?: ConversationListParams) =>
    apiClient<ConversationListResponse>(`/api/workspaces/${slug}/conversations`, {
      method: "GET",
      params: options as Record<string, string | number | boolean | undefined>,
    }),

  getById: (slug: string, id: string, options?: { limit?: number; cursor?: string }) =>
    apiClient<ConversationDetailResponse>(`/api/workspaces/${slug}/conversations/${id}`, {
      method: "GET",
      params: options,
    }),

  markAsRead: (slug: string, id: string) =>
    apiClient<{ success: boolean; markedAsRead: boolean }>(
      `/api/workspaces/${slug}/conversations/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ markAsRead: true }),
      }
    ),

  sendMessage: (slug: string, id: string, text: string, idempotencyKey: string) =>
    apiClient<{ success: boolean; message: MobileMessage; externalMessageId?: string }>(
      `/api/workspaces/${slug}/conversations/${id}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          text,
          idempotencyKey,
        }),
      }
    ),

  takeover: (slug: string, id: string) =>
    apiClient<{ success: boolean; conversation: MobileConversation }>(
      `/api/workspaces/${slug}/conversations/${id}/assignment`,
      {
        method: "POST",
        body: JSON.stringify({ action: "takeover" }),
      }
    ),

  setControlMode: (
    slug: string,
    id: string,
    controlMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED"
  ) =>
    apiClient<{ success: boolean; conversation: MobileConversation }>(
      `/api/workspaces/${slug}/conversations/${id}/assignment`,
      {
        method: "POST",
        body: JSON.stringify({ action: "control_mode", controlMode }),
      }
    ),

  generateAiSuggestion: (slug: string, id: string) =>
    apiClient<AISuggestResponse>(`/api/workspaces/${slug}/conversations/${id}/ai-suggest`, {
      method: "POST",
    }),

  translate: (
    slug: string,
    text: string,
    direction: "CUSTOMER_TO_SELLER" | "SELLER_TO_CUSTOMER",
    targetLanguage?: string,
    sourceLanguage?: string
  ) =>
    apiClient<TranslateResponse>(`/api/workspaces/${slug}/ai/language/translate`, {
      method: "POST",
      body: JSON.stringify({
        text,
        direction,
        targetLanguage: targetLanguage || (direction === "CUSTOMER_TO_SELLER" ? "en" : "hi"),
        sourceLanguage,
      }),
    }),
};
