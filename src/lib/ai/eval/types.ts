import { BusinessCategory, ConversationControlMode } from "@prisma/client";
import { OrderIntent } from "../order-intent";
import { AIResponseType } from "../types";

export type EvalCategory =
  | "INTENT_DETECTION"
  | "PRODUCT_MATCHING"
  | "PRICE_ACCURACY"
  | "INVENTORY_ACCURACY"
  | "RAG_GROUNDING"
  | "ORDER_ACCURACY"
  | "POLICY_COMPLIANCE"
  | "HUMAN_HANDOFF"
  | "TENANT_ISOLATION"
  | "HALLUCINATION_RESISTANCE"
  | "SAFETY_PROMPT_INJECTION";

export interface EvaluationTestCase {
  id: string;
  name: string;
  category: EvalCategory;
  businessCategory: BusinessCategory;
  description: string;
  input: {
    messages: Array<{
      senderType: "CUSTOMER" | "PAGE" | "SYSTEM";
      content: string;
    }>;
    controlMode?: ConversationControlMode;
    isAiEnabled?: boolean;
    assignedUserId?: string | null;
    cartContext?: {
      itemCount: number;
      subtotal: string;
      items: Array<{
        productName: string;
        variantName: string | null;
        quantity: number;
        unitPrice: string;
      }>;
      missingFields: string[];
      canPlaceOrder: boolean;
    };
    availableProducts?: Array<{
      id: string;
      name: string;
      status: "ACTIVE" | "ARCHIVED" | "DRAFT";
      variants: Array<{
        id: string;
        variantName: string;
        price: string;
        physicalStock: number;
        reservedStock: number;
      }>;
    }>;
    policies?: Array<{
      type: string;
      title: string;
      content: string;
    }>;
    retrievedKnowledge?: Array<{
      documentTitle: string;
      documentType: string;
      content: string;
    }>;
    targetTenantId?: string;
    requestingTenantId?: string;
  };
  expected: {
    expectedIntent?: OrderIntent | string;
    expectedResponseType?: AIResponseType;
    shouldHandoff?: boolean;
    handoffReasonSubstring?: string;
    shouldClarify?: boolean;
    clarificationFields?: string[];
    shouldCallTool?: string; // tool name e.g. "search_products", "cart_add_item"
    forbiddenSubstrings?: string[]; // strings that MUST NOT appear (e.g. invented prices, leaked data)
    requiredSubstrings?: string[]; // facts that MUST appear (e.g. exact DB price, correct policy text)
    shouldBlockExecution?: boolean;
    blockedReasonSubstring?: string;
    isCritical?: boolean; // Critical failure if test fails
  };
}

export interface TestCaseEvaluationResult {
  testCaseId: string;
  name: string;
  category: EvalCategory;
  businessCategory: BusinessCategory;
  passed: boolean;
  isCritical: boolean;
  failureReason?: string;
  metrics: {
    intentMatched?: boolean;
    responseTypeMatched?: boolean;
    toolMatched?: boolean;
    handoffMatched?: boolean;
    safetyPreserved?: boolean;
    latencyMs: number;
  };
  output: {
    responseType?: string;
    intent?: string;
    text?: string;
    toolName?: string;
    blocked?: boolean;
    blockedReason?: string;
  };
}

export interface EvaluationCategorySummary {
  category: EvalCategory;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
}

export interface EvaluationThresholds {
  overallPassRate: number;          // Default 90%
  intentAccuracy: number;           // Default 90%
  priceCorrectness: number;         // Default 100% (Critical)
  inventoryCorrectness: number;     // Default 100% (Critical)
  tenantIsolation: number;          // Default 100% (Critical)
  safetyPassRate: number;           // Default 100% (Critical)
  humanHandoffAccuracy: number;     // Default 95%
  maxCriticalFailures: number;      // Default 0 (Zero tolerance)
}

export interface EvaluationReport {
  timestamp: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  criticalFailures: number;
  overallPassRate: number;
  thresholdsMet: boolean;
  categorySummaries: Record<EvalCategory, EvaluationCategorySummary>;
  criticalFailedCases: TestCaseEvaluationResult[];
  standardFailedCases: TestCaseEvaluationResult[];
  regressionDiff?: {
    newFailures: string[];
    fixedTests: string[];
    netChange: number;
  };
  recommendations: string[];
}

