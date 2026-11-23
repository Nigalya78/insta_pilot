/**
 * Mobile Instagram Conversations API Endpoints
 */

import { apiClient } from "./client";
import { MobileConversation, MobileMessage } from "../../types";

export interface ConversationListResponse {
  conversations: MobileConversation[];
  nextCursor?: string;
}

export interface ConversationDetailResponse {
  conversation: MobileConversation;
  messages: MobileMessage[];
}

export const conversationsApi = {
  list: (slug: string, options?: { status?: string; unreadOnly?: boolean; search?: string }) =>
    apiClient<ConversationListResponse>(`/api/workspaces/${slug}/conversations`, {
      method: "GET",
      params: options,
    }),

  getById: (slug: string, id: string) =>
    apiClient<ConversationDetailResponse>(`/api/workspaces/${slug}/conversations/${id}`, {
      method: "GET",
    }),

  sendMessage: (slug: string, id: string, text: string) =>
    apiClient<{ message: MobileMessage }>(`/api/workspaces/${slug}/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({
        text,
        idempotencyKey: `mobile_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      }),
    }),

  setControlMode: (slug: string, id: string, controlMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED") =>
    apiClient(`/api/workspaces/${slug}/conversations/${id}/assignment`, {
      method: "POST",
      body: JSON.stringify({ action: "control_mode", controlMode }),
    }),

  generateAiSuggestion: (slug: string, id: string) =>
    apiClient<{
      status: string;
      blockedReason?: string;
      response?: { text?: string; responseType?: string; handoffReason?: string };
    }>(`/api/workspaces/${slug}/conversations/${id}/ai-suggest`, {
      method: "POST",
    }),

  translate: (slug: string, text: string, direction: "CUSTOMER_TO_SELLER" | "SELLER_TO_CUSTOMER", targetLanguage?: string) =>
    apiClient<{
      translation: {
        originalText: string;
        translatedText: string;
        targetLanguage: string;
      };
    }>(`/api/workspaces/${slug}/ai/language/translate`, {
      method: "POST",
      body: JSON.stringify({
        text,
        direction,
        targetLanguage: targetLanguage || (direction === "CUSTOMER_TO_SELLER" ? "en" : "hi"),
      }),
    }),
};

