import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPrograms,
  overrideStudentRecord,
} from "@/lib/google/sheets";
import { regenerateApplicationPdfInDrive } from "@/lib/application-pdf-drive";
import { APPLICATION_DETAIL_FIELDS, type ApplicationDetailsPatch } from "@/lib/application-fields";
import { isDraftApplication } from "@/lib/workflow";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function hasOwn(value: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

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

  const body = record(await request.json().catch(() => ({})));
  if (typeof body.reason !== "string" || !body.reason.trim()) {
    return NextResponse.json({ error: "A reason for the override is required." }, { status: 400 });
  }
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  for (const key of ["application", "payment", "details"]) {
    if (hasOwn(body, key) && (!body[key] || typeof body[key] !== "object" || Array.isArray(body[key]))) {
      return NextResponse.json({ error: `${key} must be an object.` }, { status: 400 });
    }
  }
  const applicationBody = record(body.application);
  const paymentBody = record(body.payment);
  const detailsBody = record(body.details);
  for (const key of ["full_name", "email", "program_code", "batch", "application_id", "payment_id"]) {
    if (hasOwn(body, key) && typeof body[key] !== "string") {
      return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
    }
  }
  for (const key of ["application_id"]) {
    if (hasOwn(applicationBody, key) && typeof applicationBody[key] !== "string") {
      return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
    }
  }
  for (const key of ["payment_id", "payment_date", "payment_reference"]) {
    if (hasOwn(paymentBody, key) && typeof paymentBody[key] !== "string") {
      return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
    }
  }

  // Consent belongs to the student. In particular, an admin must not be able
  // to turn a NO into a YES while correcting the rest of the record.
  if (
    hasOwn(body, "picture_consent") ||
    hasOwn(applicationBody, "picture_consent") ||
    hasOwn(detailsBody, "picture_consent")
  ) {
    return NextResponse.json(
      { error: "Picture posting consent is controlled by the student." },
      { status: 403 },
    );
  }

  const allowed = new Set([
    "website", "reason", "full_name", "email", "program_code", "batch",
    "application_id", "testimonial", "application", "details", "payment",
    "payment_id", "payment_date", "payment_reference",
    ...APPLICATION_DETAIL_FIELDS.map((field) => field.key),
  ]);
  const forbidden = Object.keys(body).find((key) => !allowed.has(key));
  if (forbidden) {
    return NextResponse.json({ error: `Invalid admin correction field: ${forbidden}` }, { status: 400 });
  }
  const protectedField = ["status", "passer_id", "signature_drive_file_id", "signature_file_url", "tracking_number", "tracking_url"]
    .find((key) => hasOwn(applicationBody, key) || hasOwn(detailsBody, key));
  if (protectedField) {
    return NextResponse.json({ error: `${protectedField} cannot be changed through this override.` }, { status: 403 });
  }
  const applicationKeys = new Set([
    "application_id", "testimonial",
    ...APPLICATION_DETAIL_FIELDS.map((field) => field.key),
  ]);
  const nestedForbidden = Object.keys(applicationBody).find((key) => !applicationKeys.has(key)) ||
    Object.keys(detailsBody).find((key) => !APPLICATION_DETAIL_FIELDS.some((field) => field.key === key)) ||
    Object.keys(paymentBody).find((key) => !["payment_id", "payment_date", "payment_reference", "status", "review_scope", "review_note"].includes(key));
  if (nestedForbidden) {
    return NextResponse.json({ error: `Invalid nested correction field: ${nestedForbidden}` }, { status: 400 });
  }
  if (hasOwn(paymentBody, "status") || hasOwn(paymentBody, "review_scope") || hasOwn(paymentBody, "review_note")) {
    return NextResponse.json(
      { error: "Payment review status must use the review workflow." },
      { status: 400 },
    );
  }

  const details: ApplicationDetailsPatch = {};
  for (const field of APPLICATION_DETAIL_FIELDS) {
    const value = hasOwn(body, field.key)
      ? body[field.key]
      : hasOwn(applicationBody, field.key)
        ? applicationBody[field.key]
        : detailsBody[field.key];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      return NextResponse.json({ error: `${field.label} must be text.` }, { status: 400 });
    }
    details[field.key] = value;
  }
  const testimonial = hasOwn(body, "testimonial")
    ? body.testimonial
    : applicationBody.testimonial;
  if (testimonial !== undefined && typeof testimonial !== "string") {
    return NextResponse.json({ error: "Testimonial must be text." }, { status: 400 });
  }
  const paymentDate = hasOwn(body, "payment_date")
    ? body.payment_date
    : paymentBody.payment_date;
  const paymentReference = hasOwn(body, "payment_reference")
    ? body.payment_reference
    : paymentBody.payment_reference;
  if (paymentDate !== undefined && typeof paymentDate !== "string") {
    return NextResponse.json({ error: "Payment date must be text." }, { status: 400 });
  }
  if (paymentReference !== undefined && typeof paymentReference !== "string") {
    return NextResponse.json({ error: "Payment reference must be text." }, { status: 400 });
  }

  try {
    const result = await overrideStudentRecord({
      passerId: params.passerId,
      applicationId: typeof body.application_id === "string"
        ? body.application_id
        : typeof applicationBody.application_id === "string"
          ? applicationBody.application_id
          : undefined,
      adminEmail: session.user.email,
      reason: typeof body.reason === "string" ? body.reason : "",
      fullName: typeof body.full_name === "string" ? body.full_name : undefined,
      email: typeof body.email === "string" ? body.email : undefined,
      programCode: typeof body.program_code === "string" ? body.program_code : undefined,
      batch: typeof body.batch === "string" ? body.batch : undefined,
      testimonial: testimonial as string | undefined,
      details,
      paymentId: typeof body.payment_id === "string"
        ? body.payment_id
        : typeof paymentBody.payment_id === "string"
          ? paymentBody.payment_id
          : undefined,
      paymentDate: paymentDate as string | undefined,
      paymentReference: paymentReference as string | undefined,
    });

    let pdf: Awaited<ReturnType<typeof regenerateApplicationPdfInDrive>> | null = null;
    let pdfError = "";
    if (result.changed && result.application && !isDraftApplication(result.application)) {
      try {
        const programs = await getPrograms();
        pdf = await regenerateApplicationPdfInDrive({
          application: result.application,
          passer: result.passer,
          program: programs.find((program) => program.code === result.application?.program_code),
          payment: result.payment,
        });
      } catch (error) {
        pdfError = error instanceof Error ? error.message : "PDF regeneration failed.";
      }
    }

    revalidatePath("/admin/monitoring");
    revalidatePath("/admin/pages");
    revalidatePath("/dashboard");
    revalidatePath(`/p/${result.passer.qr_token}`);
    const message = !result.changed
      ? "No changes were needed."
      : pdfError
        ? `Details saved, but the existing PDF could not be regenerated: ${pdfError}`
        : pdf?.status === "replaced"
          ? "Details saved and the existing Drive PDF was regenerated."
          : result.application && isDraftApplication(result.application)
            ? "Details saved. The draft PDF remains unavailable until submission."
            : "Details saved. No previously saved Drive PDF was changed.";
    return NextResponse.json({
      passer: result.passer,
      application: result.application,
      payment: result.payment,
      membership: result.membership,
      changed: result.changed,
      changedFields: result.changedFields,
      pdf,
      pdfError: pdfError || undefined,
      message,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not correct student details" },
      { status: 400 },
    );
  }
}
