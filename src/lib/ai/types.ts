import { BusinessCategory, ConversationControlMode, AITone, AIRequestStatus } from "@prisma/client";
import { z } from "zod";
import { StructuredAIResponseSchema, AIResponseTypeEnum } from "./schemas";

export type AIResponseType = z.infer<typeof AIResponseTypeEnum>;
export type StructuredAIResponse = z.infer<typeof StructuredAIResponseSchema>;

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AIModelOptions {
  model?: string;
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface AICompletionRequest {
  systemPrompt: string;
  messages: AIMessage[];
  options?: AIModelOptions;
  responseSchema?: Record<string, unknown>;
}

export interface AICompletionResponse {
  rawText: string;
  parsed: unknown;
  usage: TokenUsage;
  durationMs: number;
  provider: string;
  model: string;
}

export interface ConversationMessageContext {
  id: string;
  senderType: "CUSTOMER" | "PAGE" | "SYSTEM";
  direction: "INBOUND" | "OUTBOUND";
  content: string;
  createdAt: Date;
}

export interface RetrievedKnowledgeChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentType: string;
  content: string;
  similarity: number;
}

export interface ConversationAIContext {
  tenantId: string;
  conversationId: string;
  customerId: string | null;
  controlMode: ConversationControlMode;
  isAiEnabled: boolean;
  participantUsername: string | null;
  participantName: string | null;
  business: {
    name: string;
    category: BusinessCategory;
    description: string | null;
    currency: string;
    timezone: string;
  };
  policies: Array<{
    type: string;
    title: string;
    content: string;
  }>;
  retrievedKnowledge?: RetrievedKnowledgeChunk[];
  detectedLanguage?: {
    code: string;
    name: string;
    nativeName: string;
    script: string;
    isCodeMixed: boolean;
    confidence: number;
  };
  cart?: {
    itemCount: number;
    subtotal: string;
    totalAmount: string;
    items: Array<{
      productName: string;
      variantName: string | null;
      quantity: number;
      unitPrice: string;
      lineTotal: string;
    }>;
    missingFields: string[];
    canPlaceOrder: boolean;
    createdOrderId?: string | null;
  };
  aiSettings: {
    isEnabled: boolean;
    tone: AITone;
    language: string;
    welcomeMessage: string | null;
    customInstructions: string | null;
    requireHumanApproval: boolean;
    allowedResponseTypes: string[];
  };
  messages: ConversationMessageContext[];
}

export interface AIExecutionResult {
  status: AIRequestStatus;
  response?: StructuredAIResponse;
  blockedReason?: string;
  error?: string;
  usage?: TokenUsage;
  durationMs: number;
  provider: string;
  model: string;
}

