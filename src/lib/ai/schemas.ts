import { z } from "zod";

export const AIResponseTypeEnum = z.enum([
  "TEXT_REPLY",
  "CLARIFICATION",
  "TOOL_REQUEST",
  "HUMAN_HANDOFF",
  "NO_REPLY",
]);

export const AIToneEnum = z.enum([
  "FRIENDLY",
  "PROFESSIONAL",
  "CASUAL",
  "ENTHUSIASTIC",
  "CONCISE",
]);

export const ToolRequestSchema = z.object({
  toolName: z.string().min(1, "Tool name cannot be empty"),
  parameters: z.record(z.string(), z.unknown()).default({}),
});

export const StructuredAIResponseSchema = z.object({
  responseType: AIResponseTypeEnum,
  text: z.string().default(""),
  intent: z.string().default("GENERAL_INQUIRY"),
  confidence: z.number().min(0).max(1).default(1.0),
  clarificationFields: z.array(z.string()).default([]),
  toolRequest: ToolRequestSchema.optional().nullable(),
  handoffReason: z.string().optional().nullable(),
});

export const WorkspaceAISettingsUpdateSchema = z.object({
  isEnabled: z.boolean().optional(),
  tone: AIToneEnum.optional(),
  language: z.string().min(2).max(10).optional(),
  appLanguage: z.string().min(2).max(10).optional(),
  welcomeMessage: z.string().max(500).optional().nullable(),
  customInstructions: z.string().max(2000).optional().nullable(),
  autoReplyEnabled: z.boolean().optional(),
  requireHumanApproval: z.boolean().optional(),
  planTier: z.enum(["STARTER", "GROWTH", "PRO", "BUSINESS"]).optional(),
  monthlyReplyLimit: z.number().int().min(0).max(1000000).optional().nullable(),
  debounceMs: z.number().int().min(0).max(15000).optional(),
  allowedResponseTypes: z.array(AIResponseTypeEnum).optional(),
});

export const GenerateAISuggestionSchema = z.object({
  provider: z.string().optional(),
  model: z.string().optional(),
});

