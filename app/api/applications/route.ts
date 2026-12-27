import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  addApplication,
  listApplications,
  listPayments,
  updateApplicationTestimonial,
} from "@/lib/google/sheets";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";
import { canEditApplication, ownsApplication } from "@/lib/workflow";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";
import { applicationPdfPreviewUrl } from "@/lib/application-pdf-drive";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "admin") {
    return NextResponse.json({ error: "Admins use the admin dashboard" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const passer = await getPasserByEmail(session.user.email);
  if (!passer) {
    return NextResponse.json({ error: "Not a passer" }, { status: 403 });
  }

  const existing = (await listApplications()).filter((application) =>
    ownsApplication(application, passer),
  );
  if (existing.length > 0) {
    return NextResponse.json({ error: "Application already submitted" }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) || {};
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (body.testimonial !== undefined && typeof body.testimonial !== "string") {
    return NextResponse.json({ error: "Testimonial must be text." }, { status: 400 });
  }
  const testimonial = typeof body.testimonial === "string" ? body.testimonial.trim() : "";
  if (testimonial.length > 2000) {
    return NextResponse.json({ error: "Testimonial is too long" }, { status: 400 });
  }
  const application = await addApplication({
    passer_id: passer.passer_id,
    email: passer.email,
    program_code: passer.program_code,
    batch: passer.batch || "",
    testimonial,
  });

  // Do not upload a student PDF as a side effect of applying. The student can
  // explicitly save a copy from the dashboard after reviewing the preview.
  const applicationPdf = {
    previewUrl: applicationPdfPreviewUrl(application.application_id),
  };

  const notification = await notifyStudent({
    event: "application.submitted",
    entityType: "application",
    entityId: application.application_id,
    passerId: passer.passer_id,
    to: passer.email,
    fullName: passer.full_name,
    applicationId: application.application_id,
    programCode: passer.program_code,
    batch: passer.batch,
    dashboardUrl: membershipDashboardUrl(),
  });

  revalidatePath("/dashboard");
  revalidatePath("/admin/monitoring");
  return NextResponse.json(
    { application, notificationStatus: notification.status, applicationPdf },
    { status: 201 },
  );
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role === "admin") {
    return NextResponse.json({ error: "Admins use the admin dashboard" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const passer = await getPasserByEmail(session.user.email);
  if (!passer) {
    return NextResponse.json({ error: "Not a passer" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) || {};
  // A student edit is deliberately limited to the testimonial. Do not let a
  // crafted PATCH silently clear the testimonial or attempt to change status,
  // ownership, program, batch, payment, or any other application field.
  const forbiddenEditField = Object.keys(body).find(
    (key) => key !== "testimonial" && key !== "website",
  );
  if (forbiddenEditField) {
    return NextResponse.json(
      { error: "Only the testimonial can be edited." },
      { status: 403 },
    );
  }
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!Object.prototype.hasOwnProperty.call(body, "testimonial")) {
    return NextResponse.json(
      { error: "A testimonial value is required for this edit." },
      { status: 400 },
    );
  }
  if (typeof body.testimonial !== "string") {
    return NextResponse.json({ error: "Testimonial must be text." }, { status: 400 });
  }
  const testimonial = body.testimonial.trim();
  if (testimonial.length > 2000) {
    return NextResponse.json({ error: "Testimonial is too long" }, { status: 400 });
  }

  const application = (await listApplications())
    .filter((item) => ownsApplication(item, passer))
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at))[0];
  if (!application) {
    return NextResponse.json({ error: "Apply first" }, { status: 404 });
  }
  const payments = await listPayments();
  if (!canEditApplication(application, payments)) {
    return NextResponse.json(
      {
        error:
          "This application is already approved or has proof awaiting review. Please wait for the admin decision.",
      },
      { status: 409 },
    );
  }

  try {
    const updated = await updateApplicationTestimonial(
      application.application_id,
      testimonial,
      passer.email,
    );
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    return NextResponse.json({ application: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update application" },
      { status: 400 },
    );
  }
}
