import { AITool, ToolExecutionContext, ToolExecutionResult } from "./types";
import { searchProductsTool } from "./product-tools";
import { getProductDetailsTool } from "./product-tools";
import { checkInventoryTool } from "./inventory-tools";
import { getBusinessPoliciesTool, getDeliveryInfoTool } from "./business-tools";
import { lookupOrderTool } from "./order-tools";
import {
  cartAddItemTool,
  cartUpdateItemTool,
  cartRemoveItemTool,
  cartUpdateCustomerDetailsTool,
  cartViewSummaryTool,
  cartConfirmAndPlaceOrderTool,
} from "./cart-tools";

class ToolRegistry {
  private readonly tools = new Map<string, AITool<unknown, unknown>>();

  constructor() {
    this.register(searchProductsTool as unknown as AITool<unknown, unknown>);
    this.register(getProductDetailsTool as unknown as AITool<unknown, unknown>);
    this.register(checkInventoryTool as unknown as AITool<unknown, unknown>);
    this.register(getBusinessPoliciesTool as unknown as AITool<unknown, unknown>);
    this.register(getDeliveryInfoTool as unknown as AITool<unknown, unknown>);
    this.register(lookupOrderTool as unknown as AITool<unknown, unknown>);
    this.register(cartAddItemTool as unknown as AITool<unknown, unknown>);
    this.register(cartUpdateItemTool as unknown as AITool<unknown, unknown>);
    this.register(cartRemoveItemTool as unknown as AITool<unknown, unknown>);
    this.register(cartUpdateCustomerDetailsTool as unknown as AITool<unknown, unknown>);
    this.register(cartViewSummaryTool as unknown as AITool<unknown, unknown>);
    this.register(cartConfirmAndPlaceOrderTool as unknown as AITool<unknown, unknown>);
  }

  public register(tool: AITool<unknown, unknown>) {
    this.tools.set(tool.name, tool);
  }

  public getTool(name: string): AITool<unknown, unknown> | undefined {
    return this.tools.get(name);
  }

  public listTools(): AITool<unknown, unknown>[] {
    return Array.from(this.tools.values());
  }

  /**
   * Generates formatted documentation of available tools for inclusion in LLM system prompts.
   */
  public getToolPromptDocumentation(): string {
    const lines = ["### AVAILABLE BACKEND TOOLS (READ-ONLY):"];
    lines.push("If you need live product, stock, policy, or order facts, or need to manage the customer's cart or place a confirmed order, output `responseType: \"TOOL_REQUEST\"` with the appropriate `toolRequest` object.\n");

    for (const tool of this.tools.values()) {
      lines.push(`- **Tool Name**: \`${tool.name}\``);
      lines.push(`  **Description**: ${tool.description}`);
      lines.push(`  **Is Mutating**: ${tool.isMutating ? "true (Stateful)" : "false (Read-only)"}`);
      lines.push("");
    }

    lines.push("Example tool request JSON:");
    lines.push(
      JSON.stringify(
        {
          responseType: "TOOL_REQUEST",
          text: "Checking product catalog...",
          intent: "PRODUCT_SEARCH",
          confidence: 0.95,
          toolRequest: {
            toolName: "search_products",
            parameters: { query: "silk saree" },
          },
        },
        null,
        2
      )
    );

    return lines.join("\n");
  }

  /**
   * Securely executes a tool by name with trusted context and timeout protection.
   */
  public async executeTool(
    name: string,
    rawParams: unknown,
    context: ToolExecutionContext,
    timeoutMs: number = 5000
  ): Promise<ToolExecutionResult> {
    const startTime = Date.now();
    const tool = this.getTool(name);

    if (!tool) {
      return {
        toolName: name,
        success: false,
        error: `Unknown tool name: "${name}". Available tools: ${Array.from(this.tools.keys()).join(", ")}`,
        durationMs: Date.now() - startTime,
      };
    }

    // Security check: Mutating operations require active conversation session context
    if (tool.isMutating && !context.conversationId) {
      return {
        toolName: name,
        success: false,
        error: `Tool "${name}" is marked mutating and cannot be executed by AI in read-only mode without active conversation context.`,
        durationMs: Date.now() - startTime,
      };
    }

    // Validate input arguments using Zod
    const inputValidation = tool.inputSchema.safeParse(rawParams || {});
    if (!inputValidation.success) {
      return {
        toolName: name,
        success: false,
        error: `Invalid parameters for tool "${name}": ${inputValidation.error.message}`,
        durationMs: Date.now() - startTime,
      };
    }

    // Execute with timeout protection
    let timeoutId: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Tool execution for "${name}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      const result = await Promise.race([
        tool.execute(inputValidation.data, context),
        timeoutPromise,
      ]);

      clearTimeout(timeoutId);

      // Validate output using Zod
      const outputValidation = tool.outputSchema.safeParse(result);
      if (!outputValidation.success) {
        return {
          toolName: name,
          success: false,
          error: `Tool "${name}" output failed schema validation: ${outputValidation.error.message}`,
          durationMs: Date.now() - startTime,
        };
      }

      return {
        toolName: name,
        success: true,
        data: outputValidation.data,
        durationMs: Date.now() - startTime,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      return {
        toolName: name,
        success: false,
        error: err instanceof Error ? err.message : String(err),
        durationMs: Date.now() - startTime,
      };
    }
  }
}

export const toolRegistry = new ToolRegistry();
