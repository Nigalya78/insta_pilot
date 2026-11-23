/**
 * Authoritative Shipping Calculator & Override Service
 */

import { prisma } from "@/lib/prisma";
import { Prisma, RateCalculationType, TenantRole } from "@prisma/client";
import { assertTenantAccess } from "@/lib/tenant/context";
import { CalculatedShippingRate } from "./types";
import {
  CalculateShippingInput,
  calculateShippingSchema,
  ShippingOverrideInput,
  shippingOverrideSchema,
} from "./validation";

export class ShippingCalculationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ShippingCalculationError";
  }
}

/**
 * Calculates authoritative shipping charge for a tenant based on configured rules:
 * 1. Free Shipping Threshold
 * 2. Zone-based matching (by pincode or state)
 * 3. Weight-tier calculations (base + incremental)
 * 4. Tenant flat-rate fallback
 */
export async function calculateShippingCharge(
  tenantId: string,
  input: CalculateShippingInput
): Promise<CalculatedShippingRate> {
  const validated = calculateShippingSchema.parse(input);
  const subtotalDec = new Prisma.Decimal(validated.orderSubtotal.toString());
  const weightGrams = validated.totalWeightGrams;

  // Retrieve tenant's shipping configuration
  const config = await prisma.shippingConfiguration.findUnique({
    where: { tenantId },
  });

  const flatRateDec = config?.flatRate ?? new Prisma.Decimal("50.00");

  // Rule 1: Free Shipping Threshold
  if (
    config?.enableFreeShipping &&
    config.freeShippingThreshold !== null &&
    subtotalDec.greaterThanOrEqualTo(config.freeShippingThreshold)
  ) {
    return {
      shippingCharge: new Prisma.Decimal("0.00"),
      ruleName: "FREE_SHIPPING_THRESHOLD",
      calculationType: RateCalculationType.FLAT,
      isFreeShipping: true,
      estimatedDeliveryDaysMin: 2,
      estimatedDeliveryDaysMax: 5,
      breakdown: {
        baseRate: new Prisma.Decimal("0.00"),
        weightCharge: new Prisma.Decimal("0.00"),
        zoneCharge: new Prisma.Decimal("0.00"),
        discount: flatRateDec,
      },
    };
  }

  // Rule 2: Zone-based matching if enabled
  if (config?.enableZones && (validated.deliveryPincode || validated.deliveryState)) {
    const zones = await prisma.shippingZone.findMany({
      where: {
        tenantId,
        isActive: true,
      },
      include: {
        rates: {
          where: { isActive: true },
          orderBy: { baseRate: "asc" },
        },
      },
    });

    let matchedZone = null;

    // First attempt pincode exact match
    if (validated.deliveryPincode) {
      matchedZone = zones.find((z) =>
        z.pincodes.includes(validated.deliveryPincode!)
      );
    }

    // Fallback to state match
    if (!matchedZone && validated.deliveryState) {
      const normalizedState = validated.deliveryState.trim().toLowerCase();
      matchedZone = zones.find((z) =>
        z.states.some((s) => s.trim().toLowerCase() === normalizedState)
      );
    }

    if (matchedZone && matchedZone.rates.length > 0) {
      const rate = matchedZone.rates[0];
      const baseRateDec = new Prisma.Decimal(rate.baseRate.toString());

      if (rate.calculationType === RateCalculationType.WEIGHT_BASED) {
        let weightCharge = new Prisma.Decimal("0.00");
        if (weightGrams > rate.baseWeightGrams && rate.incrementalWeightGrams > 0) {
          const excessWeight = weightGrams - rate.baseWeightGrams;
          const units = Math.ceil(excessWeight / rate.incrementalWeightGrams);
          const incRate = new Prisma.Decimal(rate.incrementalRate.toString());
          weightCharge = incRate.mul(units);
        }

        const totalShipping = baseRateDec.add(weightCharge);

        return {
          shippingCharge: totalShipping,
          ruleName: `ZONE_WEIGHT_${matchedZone.code}`,
          calculationType: RateCalculationType.WEIGHT_BASED,
          isFreeShipping: false,
          zoneName: matchedZone.name,
          estimatedDeliveryDaysMin: rate.estimatedDeliveryDaysMin ?? 2,
          estimatedDeliveryDaysMax: rate.estimatedDeliveryDaysMax ?? 5,
          breakdown: {
            baseRate: baseRateDec,
            weightCharge,
            zoneCharge: baseRateDec,
            discount: new Prisma.Decimal("0.00"),
          },
        };
      }

      // Flat rate within Zone
      return {
        shippingCharge: baseRateDec,
        ruleName: `ZONE_FLAT_${matchedZone.code}`,
        calculationType: RateCalculationType.FLAT,
        isFreeShipping: false,
        zoneName: matchedZone.name,
        estimatedDeliveryDaysMin: rate.estimatedDeliveryDaysMin ?? 2,
        estimatedDeliveryDaysMax: rate.estimatedDeliveryDaysMax ?? 5,
        breakdown: {
          baseRate: baseRateDec,
          weightCharge: new Prisma.Decimal("0.00"),
          zoneCharge: baseRateDec,
          discount: new Prisma.Decimal("0.00"),
        },
      };
    }
  }

  // Rule 3: Weight Tiers if enabled on Tenant Level
  if (config?.enableWeightTiers) {
    const baseWeight = config.defaultWeightGrams || 500;
    let totalRate = flatRateDec;

    if (weightGrams > baseWeight) {
      const excessWeight = weightGrams - baseWeight;
      const units = Math.ceil(excessWeight / 500); // 500g default increments
      const incrementalCharge = new Prisma.Decimal("25.00").mul(units);
      totalRate = totalRate.add(incrementalCharge);

      return {
        shippingCharge: totalRate,
        ruleName: "WEIGHT_TIER_DEFAULT",
        calculationType: RateCalculationType.WEIGHT_BASED,
        isFreeShipping: false,
        estimatedDeliveryDaysMin: 2,
        estimatedDeliveryDaysMax: 5,
        breakdown: {
          baseRate: flatRateDec,
          weightCharge: incrementalCharge,
          zoneCharge: new Prisma.Decimal("0.00"),
          discount: new Prisma.Decimal("0.00"),
        },
      };
    }
  }

  // Rule 4: Standard Flat Rate Fallback
  return {
    shippingCharge: flatRateDec,
    ruleName: "FLAT_RATE_DEFAULT",
    calculationType: RateCalculationType.FLAT,
    isFreeShipping: flatRateDec.isZero(),
    estimatedDeliveryDaysMin: 2,
    estimatedDeliveryDaysMax: 5,
    breakdown: {
      baseRate: flatRateDec,
      weightCharge: new Prisma.Decimal("0.00"),
      zoneCharge: new Prisma.Decimal("0.00"),
      discount: new Prisma.Decimal("0.00"),
    },
  };
}

/**
 * Manually overrides shipping charge on an existing order with audit logging.
 * Enforces role restriction (OWNER, ADMIN, AGENT) and recalculates order total atomically.
 */
export async function overrideOrderShippingCharge(
  userId: string,
  tenantSlug: string,
  orderId: string,
  input: ShippingOverrideInput
) {
  const validated = shippingOverrideSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
    });

    if (!order || order.tenantId !== context.tenantId) {
      throw new ShippingCalculationError("Order not found in this workspace");
    }

    const previousAmount = order.shippingAmount;
    const newAmount = new Prisma.Decimal(validated.newShippingAmount.toString());

    // Calculate new total: subtotal - discount + newShipping + tax
    const newTotal = order.subtotal
      .sub(order.discountAmount)
      .add(newAmount)
      .add(order.taxAmount);

    if (newTotal.lessThan(0)) {
      throw new ShippingCalculationError("Order total cannot be negative after shipping adjustment");
    }

    // 1. Update Order
    const updatedOrder = await tx.order.update({
      where: { id: orderId },
      data: {
        shippingAmount: newAmount,
        totalAmount: newTotal,
      },
      include: {
        items: true,
        customer: true,
      },
    });

    // 2. Record immutable audit log
    const auditLog = await tx.shippingChargeOverrideLog.create({
      data: {
        tenantId: context.tenantId,
        orderId,
        previousAmount,
        newAmount,
        reason: validated.reason,
        overriddenBy: userId,
      },
    });

    return {
      order: updatedOrder,
      auditLog,
    };
  });
}

