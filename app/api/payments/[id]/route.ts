import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  updatePaymentStatus,
} from "@/lib/google/sheets";
import { verifyCsrfRequest } from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) || {};
  if (!["approved", "rejected"].includes(body.status)) {
    return NextResponse.json({ error: "Bad status" }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 1000) {
    return NextResponse.json({ error: "Review note is too long" }, { status: 400 });
  }
  if (body.status === "rejected" && !note) {
    return NextResponse.json(
      { error: "Add a short reason so the student knows what to fix." },
      { status: 400 },
    );
  }

  try {
    const payment = await updatePaymentStatus(
      params.id,
      body.status as "approved" | "rejected",
      session.user.email,
      note,
    );
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/renewals");
    revalidatePath("/directory");
    const passer = await getPasserByEmail(payment.email);
    if (passer) revalidatePath(`/p/${passer.qr_token}`);
    return NextResponse.json({ payment });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Update failed" },
      { status: 400 },
    );
  }
}
