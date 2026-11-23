import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  setDefaultCustomerAddress,
  CustomerNotFoundError,
  CustomerAddressNotFoundError,
} from "@/lib/customer/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string; addressId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId, addressId } = await params;

  try {
    const address = await setDefaultCustomerAddress(
      session.user.id,
      slug,
      customerId,
      addressId
    );
    return NextResponse.json(
      { message: "Default address updated successfully", address },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof CustomerNotFoundError || error instanceof CustomerAddressNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Set default address error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

