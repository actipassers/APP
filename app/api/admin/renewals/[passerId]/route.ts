import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserById,
  renewMembershipForPasser,
} from "@/lib/google/sheets";
import { DEFAULT_RENEWAL_MONTHS } from "@/lib/membership";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { passerId: string } },
) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) || {};
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const passer = await getPasserById(params.passerId);
  if (!passer) {
    return NextResponse.json({ error: "Passer not found" }, { status: 404 });
  }

  const periodMonths =
    body.periodMonths === undefined
      ? DEFAULT_RENEWAL_MONTHS
      : Number(body.periodMonths);
  const reason =
    typeof body.reason === "string" && body.reason.trim()
      ? body.reason.trim().slice(0, 500)
      : "Admin renewal";

  try {
    const result = await renewMembershipForPasser(passer, {
      adminEmail: session.user.email,
      periodMonths,
      reason,
    });
    revalidatePath(`/p/${passer.qr_token}`);
    revalidatePath("/dashboard");
    revalidatePath("/admin/renewals");
    return NextResponse.json({ membership: result.membership });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Renewal failed" },
      { status: 400 },
    );
  }
}
