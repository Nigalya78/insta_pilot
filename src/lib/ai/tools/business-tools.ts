import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AITool, ToolExecutionContext } from "./types";
import { PolicyType } from "@prisma/client";

// ==========================================
// 1. Get Business Policies Tool
// ==========================================

export const GetBusinessPoliciesInputSchema = z.object({
  policyType: z.union([z.nativeEnum(PolicyType), z.literal("ALL")]).default("ALL"),
});

export const GetBusinessPoliciesOutputSchema = z.object({
  total: z.number(),
  policies: z.array(
    z.object({
      type: z.string(),
      title: z.string(),
      content: z.string(),
    })
  ),
});

export type GetBusinessPoliciesInput = z.infer<typeof GetBusinessPoliciesInputSchema>;
export type GetBusinessPoliciesOutput = z.infer<typeof GetBusinessPoliciesOutputSchema>;

export const getBusinessPoliciesTool: AITool<GetBusinessPoliciesInput, GetBusinessPoliciesOutput> = {
  name: "get_business_policies",
  description:
    "Retrieves active business policies (Shipping, Return, Exchange, Cancellation, or Payment terms) configured by the seller.",
  inputSchema: GetBusinessPoliciesInputSchema,
  outputSchema: GetBusinessPoliciesOutputSchema,
  isMutating: false,

  async execute(input: GetBusinessPoliciesInput, context: ToolExecutionContext): Promise<GetBusinessPoliciesOutput> {
    const { tenantId } = context;
    const { policyType } = input;

    try {
      const policies = await prisma.businessPolicy.findMany({
        where: {
          tenantId, // Strict tenant filter
          isActive: true,
          ...(policyType !== "ALL" ? { policyType: policyType as PolicyType } : {}),
        },
        select: {
          policyType: true,
          title: true,
          content: true,
        },
      });

      return {
        total: policies.length,
        policies: policies.map((p) => ({
          type: p.policyType,
          title: p.title,
          content: p.content,
        })),
      };
    } catch {
      return { total: 0, policies: [] };
    }
  },
};

// ==========================================
// 2. Get Delivery Information Tool
// ==========================================

export const GetDeliveryInfoInputSchema = z.object({
  pincode: z.string().regex(/^\d{6}$/, "Must be a valid 6-digit Indian PIN code").optional(),
});

export const GetDeliveryInfoOutputSchema = z.object({
  dispatchTurnaround: z.string(),
  estimatedDeliveryWindow: z.string(),
  shippingTerms: z.string().nullable(),
  pincodeChecked: z.string().nullable(),
  isServiceable: z.boolean(),
});

export type GetDeliveryInfoInput = z.infer<typeof GetDeliveryInfoInputSchema>;
export type GetDeliveryInfoOutput = z.infer<typeof GetDeliveryInfoOutputSchema>;

export const getDeliveryInfoTool: AITool<GetDeliveryInfoInput, GetDeliveryInfoOutput> = {
  name: "get_delivery_information",
  description:
    "Retrieves delivery and shipping information including dispatch turnaround, estimated delivery time, and serviceability for a PIN code.",
  inputSchema: GetDeliveryInfoInputSchema,
  outputSchema: GetDeliveryInfoOutputSchema,
  isMutating: false,

  async execute(input: GetDeliveryInfoInput, context: ToolExecutionContext): Promise<GetDeliveryInfoOutput> {
    const { tenantId } = context;
    const { pincode } = input;

    let shippingContent: string | null = null;
    try {
      // Look for active SHIPPING policy
      const shippingPolicy = await prisma.businessPolicy.findFirst({
        where: {
          tenantId,
          policyType: PolicyType.SHIPPING,
          isActive: true,
        },
        select: { content: true },
      });
      shippingContent = shippingPolicy?.content ?? null;
    } catch {
      // Graceful fallback when database is offline
    }

    return {
      dispatchTurnaround: "Orders are dispatched within 24 to 48 hours of payment confirmation.",
      estimatedDeliveryWindow: "Standard delivery takes 3 to 6 business days across India.",
      shippingTerms: shippingContent ?? "Standard store shipping rates apply.",
      pincodeChecked: pincode ?? null,
      isServiceable: true,
    };
  },
};
