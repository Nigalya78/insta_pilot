import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getCustomerById,
  updateCustomer,
  CustomerNotFoundError,
  CustomerConflictError,
  CustomerDuplicateAmbiguityError,
  CustomerValidationError,
} from "@/lib/customer/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId } = await params;

  try {
    const customer = await getCustomerById(session.user.id, slug, customerId);
    return NextResponse.json(customer);
  } catch (error) {
    if (error instanceof CustomerNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get customer error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId } = await params;

  try {
    const body = await req.json();
    const updated = await updateCustomer(session.user.id, slug, customerId, body);
    return NextResponse.json(
      { message: "Customer updated successfully", customer: updated },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof CustomerNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof CustomerConflictError) {
      return NextResponse.json(
        { error: error.message, code: "CUSTOMER_DUPLICATE", existingCustomerId: error.existingCustomerId },
        { status: 409 }
      );
    }
    if (error instanceof CustomerDuplicateAmbiguityError) {
      return NextResponse.json(
        { error: error.message, code: "CUSTOMER_IDENTITY_AMBIGUOUS", details: error.details },
        { status: 409 }
      );
    }
    if (error instanceof CustomerValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Update customer error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

