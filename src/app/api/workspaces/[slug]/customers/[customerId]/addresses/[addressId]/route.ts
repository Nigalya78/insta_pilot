import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  updateCustomerAddress,
  deleteCustomerAddress,
  CustomerNotFoundError,
  CustomerAddressNotFoundError,
  CustomerValidationError,
} from "@/lib/customer/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string; addressId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId, addressId } = await params;

  try {
    const body = await req.json();
    const updated = await updateCustomerAddress(
      session.user.id,
      slug,
      customerId,
      addressId,
      body
    );
    return NextResponse.json(
      { message: "Address updated successfully", address: updated },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof CustomerNotFoundError || error instanceof CustomerAddressNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof CustomerValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Update customer address error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string; addressId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId, addressId } = await params;

  try {
    const result = await deleteCustomerAddress(
      session.user.id,
      slug,
      customerId,
      addressId
    );
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof CustomerNotFoundError || error instanceof CustomerAddressNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Delete customer address error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

