import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { updatePasserName } from "@/lib/google/sheets";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function PATCH(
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
  const fullName = typeof body.full_name === "string" ? body.full_name : "";
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";

  try {
    const passer = await updatePasserName(
      params.passerId,
      fullName,
      session.user.email,
      reason || "Admin name correction",
    );
    revalidatePath("/directory");
    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/pages");
    revalidatePath("/dashboard");
    revalidatePath(`/p/${passer.qr_token}`);
    return NextResponse.json({ passer });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not correct name" },
      { status: 400 },
    );
  }
}
