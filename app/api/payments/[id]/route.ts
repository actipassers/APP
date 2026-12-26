import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { updatePaymentStatus } from "@/lib/google/sheets";
import { verifyCsrfRequest } from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  if (!["approved", "rejected"].includes(body.status)) {
    return NextResponse.json({ error: "Bad status" }, { status: 400 });
  }

  try {
    await updatePaymentStatus(
      params.id,
      body.status as "approved" | "rejected",
      session.user.email || "admin",
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Update failed" },
      { status: 400 },
    );
  }
}
