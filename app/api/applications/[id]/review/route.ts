import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { reviewApplicationAndProof } from "@/lib/google/sheets";
import { verifyCsrfRequest, isHoneypotTriggered } from "@/lib/http-security";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";
import {
  CORRECTION_SCOPES,
  notificationEmailForOwner,
  type CorrectionScope,
  type ReviewDecision,
} from "@/lib/workflow";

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
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const decision = body.decision || body.status;
  if (!["approved", "rejected"].includes(decision)) {
    return NextResponse.json({ error: "Bad review decision" }, { status: 400 });
  }
  const scope = body.scope || body.correctionScope ||
    (decision === "approved" ? "combined" : "proof");
  if (!CORRECTION_SCOPES.includes(scope)) {
    return NextResponse.json({ error: "Bad correction scope" }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 1000) {
    return NextResponse.json({ error: "Review note is too long" }, { status: 400 });
  }
  if (decision === "rejected" && !note) {
    return NextResponse.json(
      { error: "Add a short reason so the student knows what to fix." },
      { status: 400 },
    );
  }

  try {
    const result = await reviewApplicationAndProof({
      applicationId: params.id,
      paymentId: typeof body.paymentId === "string" ? body.paymentId : undefined,
      decision: decision as ReviewDecision,
      scope: scope as CorrectionScope,
      reviewer: session.user.email,
      note,
    });
    const event = result.decision === "approved"
      ? "application.approved"
      : result.scope === "proof"
        ? "application.corrections_requested"
        : "application.rejected";
    const recipient = notificationEmailForOwner(result.application, result.passer);
    const notification = result.changed && recipient
      ? await notifyStudent({
          event,
          entityType: "application",
          entityId: result.application.application_id,
          passerId: result.application.passer_id,
          to: recipient,
          fullName: result.passer?.full_name || result.application.email,
          applicationId: result.application.application_id,
          paymentId: result.payment?.payment_id,
          programCode: result.application.program_code,
          batch: result.application.batch,
          note,
          dashboardUrl: membershipDashboardUrl(),
          membershipValidUntil: result.membership?.valid_until,
        })
      : {
          status: "skipped" as const,
          provider: "https-email-relay",
          error: result.changed
            ? "Passer owner could not be resolved; notification skipped."
            : "Duplicate review ignored.",
        };
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/renewals");
    revalidatePath("/directory");
    if (result.passer) revalidatePath(`/p/${result.passer.qr_token}`);
    return NextResponse.json({
      application: result.application,
      payment: result.payment,
      membership: result.membership,
      notificationStatus: notification.status,
      duplicate: !result.changed,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Review failed" },
      { status: 400 },
    );
  }
}
