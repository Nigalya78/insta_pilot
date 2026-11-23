import { z } from "zod";
import { TenantRole } from "@prisma/client";

/**
 * Trusted backend context passed into tool execution.
 * Never generated or trusted from model output.
 */
export interface ToolExecutionContext {
  tenantId: string;
  userId?: string;
  conversationId?: string;
  customerId?: string | null;
  role?: TenantRole;
}

/**
 * Standard definition of an AI backend tool.
 */
export interface AITool<TInput = unknown, TOutput = unknown> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodType<TInput>;
  readonly outputSchema: z.ZodType<TOutput>;
  readonly requiredRole?: TenantRole;
  readonly isMutating: boolean; // Must be false for Prompt 50 read-only tools
  execute(input: TInput, context: ToolExecutionContext): Promise<TOutput>;
}

/**
 * Result returned from executing a tool.
 */
export interface ToolExecutionResult {
  toolName: string;
  success: boolean;
  data?: unknown;
  error?: string;
  durationMs: number;
}

