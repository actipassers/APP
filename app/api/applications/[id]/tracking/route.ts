import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  getPasserById,
  updateApplicationTracking,
} from "@/lib/google/sheets";
import { notificationEmailForOwner } from "@/lib/workflow";
import { isHoneypotTriggered, verifyCsrfRequest } from "@/lib/http-security";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";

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
  for (const [key, maxLength] of [
    ["trackingNumber", 100],
    ["trackingUrl", 2000],
    ["trackingStatus", 50],
  ] as const) {
    const value = body[key];
    if (value !== undefined && typeof value !== "string") {
      return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
    }
    if (typeof value === "string" && value.length > maxLength) {
      return NextResponse.json(
        { error: `${key} is too long.` },
        { status: 400 },
      );
    }
    if (typeof value === "string" && /[\u0000-\u001f\u007f]/.test(value)) {
      return NextResponse.json(
        { error: `${key} contains invalid characters.` },
        { status: 400 },
      );
    }
  }
  const input = {
    trackingNumber: typeof body.trackingNumber === "string" ? body.trackingNumber : undefined,
    trackingUrl: typeof body.trackingUrl === "string" ? body.trackingUrl : undefined,
    trackingStatus: typeof body.trackingStatus === "string" ? body.trackingStatus : undefined,
  };
  try {
    const result = await updateApplicationTracking(
      params.id,
      input,
      session.user.email,
    );
    const application = result.application;
    const passer = application.passer_id
      ? await getPasserById(application.passer_id)
      : await getPasserByEmail(application.email);
    const recipient = notificationEmailForOwner(application, passer);
    const notification = result.changed && recipient
      ? await notifyStudent({
          event: "tracking.updated",
          entityType: "application",
          entityId: application.application_id,
          passerId: application.passer_id,
          to: recipient,
          fullName: passer?.full_name || application.email,
          applicationId: application.application_id,
          programCode: application.program_code,
          batch: application.batch,
          note: application.tracking_status,
          dashboardUrl: membershipDashboardUrl(),
          trackingNumber: application.tracking_number,
          trackingUrl: application.tracking_url,
        })
      : {
          status: "skipped" as const,
          provider: "https-email-relay",
          error: result.changed
            ? "Passer owner could not be resolved; notification skipped."
            : "Duplicate tracking update ignored.",
        };
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/tracking");
    return NextResponse.json({
      application,
      notificationStatus: notification.status,
      duplicate: !result.changed,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Tracking update failed" },
      { status: 400 },
    );
  }
}
