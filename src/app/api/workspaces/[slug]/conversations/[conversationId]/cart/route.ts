import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  getCartSummary,
  addItemToCart,
  updateCartItemQuantity,
  removeCartItem,
  updateCartCustomerDetails,
  confirmAndPlaceOrder,
  clearCart,
} from "@/lib/order/conversational-cart";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug);
    const summary = await getCartSummary(context.tenantId, conversationId);
    return NextResponse.json(summary);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to retrieve conversation cart" },
      { status: 400 }
    );
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug);
    const body = await req.json();

    switch (body.action) {
      case "ADD_ITEM": {
        const result = await addItemToCart(context.tenantId, conversationId, {
          productQuery: body.productQuery,
          productId: body.productId,
          variantId: body.variantId,
          variantName: body.variantName,
          quantity: body.quantity,
        });
        return NextResponse.json(result);
      }

      case "UPDATE_QUANTITY": {
        const result = await updateCartItemQuantity(context.tenantId, conversationId, {
          itemId: body.itemId,
          productId: body.productId,
          variantId: body.variantId,
          quantity: body.quantity,
        });
        return NextResponse.json(result);
      }

      case "REMOVE_ITEM": {
        const result = await removeCartItem(context.tenantId, conversationId, {
          itemId: body.itemId,
          productId: body.productId,
          variantId: body.variantId,
        });
        return NextResponse.json(result);
      }

      case "UPDATE_CUSTOMER": {
        const result = await updateCartCustomerDetails(context.tenantId, conversationId, {
          name: body.name,
          phone: body.phone,
          email: body.email,
          addressLine1: body.addressLine1,
          addressLine2: body.addressLine2,
          city: body.city,
          state: body.state,
          pincode: body.pincode,
          country: body.country,
          customerNote: body.customerNote,
        });
        return NextResponse.json(result);
      }

      case "CONFIRM_ORDER": {
        const result = await confirmAndPlaceOrder(context.tenantId, conversationId, {
          userId: session.user.id,
          explicitCustomerConfirmation: Boolean(body.explicitCustomerConfirmation),
        });
        return NextResponse.json(result);
      }

      case "CLEAR": {
        const result = await clearCart(context.tenantId, conversationId);
        return NextResponse.json(result);
      }

      default:
        return NextResponse.json(
          { error: `Unsupported action: ${body.action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Cart operation failed" },
      { status: 400 }
    );
  }
}

