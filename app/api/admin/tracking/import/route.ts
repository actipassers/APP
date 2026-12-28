import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  getPasserById,
  listApplications,
  updateApplicationTracking,
} from "@/lib/google/sheets";
import { readPasserFile } from "@/lib/excel";
import { mapTrackingRecords } from "@/lib/tracking-import";
import { isDraftApplication, notificationEmailForOwner } from "@/lib/workflow";
import { isHoneypotTriggered, verifyCsrfRequest } from "@/lib/http-security";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";

export const dynamic = "force-dynamic";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Upload a CSV or XLSX tracking file." },
        { status: 400 },
      );
    }
    const form = await request.formData();
    if (isHoneypotTriggered(form.get("website"))) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const uploaded = form.get("file");
    if (!uploaded || typeof uploaded === "string") {
      return NextResponse.json({ error: "Choose a tracking file." }, { status: 400 });
    }
    if (uploaded.size === 0 || uploaded.size > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "The tracking file must be between 1 byte and 5 MB." },
        { status: 400 },
      );
    }

    const values = await readPasserFile({
      buffer: Buffer.from(await uploaded.arrayBuffer()),
      fileName: uploaded.name,
      mimeType: uploaded.type,
    });
    if (values.length > MAX_IMPORT_ROWS + 1) {
      return NextResponse.json(
        { error: `Import at most ${MAX_IMPORT_ROWS} tracking rows at a time.` },
        { status: 400 },
      );
    }

    const applications = (await listApplications()).filter(
      (application) => !isDraftApplication(application),
    );
    const mapped = mapTrackingRecords(values, applications);
    if (mapped.items.length === 0) {
      return NextResponse.json(
        { error: "No valid tracking rows found.", errors: mapped.errors },
        { status: 400 },
      );
    }

    const errors = [...mapped.errors];
    const results: {
      applicationId: string;
      updated: boolean;
      notificationStatus: string;
    }[] = [];
    let updated = 0;
    let emailed = 0;
    let failed = 0;

    for (const item of mapped.items) {
      try {
        const originalApplication = applications.find(
          (application) => application.application_id === item.applicationId,
        );
        if (!originalApplication) throw new Error("Application not found.");
        const passer = originalApplication.passer_id
          ? await getPasserById(originalApplication.passer_id)
          : await getPasserByEmail(originalApplication.email);
        const recipient = notificationEmailForOwner(originalApplication, passer);
        const result = await updateApplicationTracking(
          item.applicationId,
          {
            trackingNumber: item.trackingNumber,
            trackingUrl: item.trackingUrl,
            trackingStatus: item.trackingStatus,
          },
          session.user.email,
        );
        const application = result.application;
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
        if (result.changed) updated += 1;
        if (notification.status === "sent") emailed += 1;
        results.push({
          applicationId: application.application_id,
          updated: result.changed,
          notificationStatus: notification.status,
        });
      } catch (error) {
        failed += 1;
        errors.push(
          `Row ${item.rowNumber}: ${error instanceof Error ? error.message : "Tracking update failed."}`,
        );
      }
    }

    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/tracking");
    revalidatePath("/dashboard");
    const status = updated === 0 && results.length === 0 && errors.length > 0 ? 400 : 200;
    return NextResponse.json(
      {
        updated,
        skipped: mapped.skipped + results.filter((result) => !result.updated).length,
        failed,
        emailed,
        results,
        errors,
      },
      { status },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Tracking import failed." },
      { status: 400 },
    );
  }
}
