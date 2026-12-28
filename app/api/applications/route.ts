import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  addApplication,
  listApplications,
  listPayments,
  listAdminEmails,
  updateApplicationTestimonial,
  updateApplicationDetails,
} from "@/lib/google/sheets";
import { uploadToDrive } from "@/lib/google/drive";
import {
  APPLICATION_DETAIL_KEYS,
  normalizeApplicationDetails,
  normalizePictureConsent,
} from "@/lib/application-fields";
import {
  enrollmentSignatureFileName,
  validateMembershipImage,
} from "@/lib/membership-files";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";
import {
  canEditApplication,
  canResumeLegacyOnboarding,
  isDraftApplication,
  isLegacyOnboardingIncomplete,
  ownsApplication,
  paymentsForApplication,
  selectStudentApplication,
} from "@/lib/workflow";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";
import { applicationPdfPreviewUrl } from "@/lib/application-pdf-drive";

export const dynamic = "force-dynamic";

const EDITABLE_KEYS = new Set([
  "website",
  "form_version",
  "testimonial",
  "signature_confirmed",
  "picture_consent",
  ...APPLICATION_DETAIL_KEYS,
]);

type ApplicationRequest = {
  body: Record<string, unknown>;
  signatureFile: File | null;
};

async function readApplicationRequest(request: NextRequest): Promise<ApplicationRequest> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    const parsed = await request.json().catch(() => ({}));
    const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
    return { body, signatureFile: null };
  }
  const form = await request.formData();
  const body: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (key !== "signature") body[key] = value;
  }
  const signature = form.get("signature");
  return {
    body,
    signatureFile: signature && typeof signature !== "string" ? signature : null,
  };
}

function hasOwn(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function findForbiddenEditField(body: Record<string, unknown>): string | undefined {
  return Object.keys(body).find((key) => !EDITABLE_KEYS.has(key));
}

async function uploadSignature(
  file: File,
  passer: { email: string; passer_id: string; program_code: string; batch?: string },
  application: { batch?: string },
) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const validated = validateMembershipImage(buffer, file.type);
  if (validated.error || !validated.mime) {
    throw new Error(validated.error || "Upload a valid signature image.");
  }
  const admins = await listAdminEmails().catch(() => []);
  const batch = [application.batch, passer.batch]
    .map((value) => String(value || "").trim())
    .find(Boolean) || "Unassigned";
  return uploadToDrive(
    buffer,
    enrollmentSignatureFileName(passer.program_code, passer.passer_id, validated.mime),
    validated.mime,
    {
      programCode: passer.program_code,
      batch,
      viewerEmails: [passer.email, ...admins],
    },
  );
}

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
  if (existing.some((application) => !isDraftApplication(application))) {
    return NextResponse.json({ error: "Application already submitted" }, { status: 400 });
  }
  if (existing.some(isDraftApplication)) {
    return NextResponse.json(
      { error: "Finish your guided application from the current step." },
      { status: 400 },
    );
  }

  const { body, signatureFile } = await readApplicationRequest(request);
  if (Object.keys(body).some((key) => !EDITABLE_KEYS.has(key))) {
    return NextResponse.json({ error: "Invalid application field" }, { status: 400 });
  }
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const normalized = normalizeApplicationDetails(body);
  if (normalized.error) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }
  const fullForm = body.form_version === "full";
  const requiresFullForm =
    fullForm ||
    Boolean(signatureFile) ||
    hasOwn(body, "signature_confirmed") ||
    hasOwn(body, "picture_consent") ||
    APPLICATION_DETAIL_KEYS.some((key) => hasOwn(body, key));
  if (requiresFullForm && !fullForm) {
    return NextResponse.json(
      { error: "Use the full membership application form for these fields." },
      { status: 400 },
    );
  }
  if (fullForm && normalized.signatureConfirmed !== true) {
    return NextResponse.json(
      { error: "Confirm that the enrollment signature will be used for my membership ID." },
      { status: 400 },
    );
  }
  if (fullForm && !signatureFile) {
    return NextResponse.json({ error: "Upload your enrollment signature." }, { status: 400 });
  }

  let signature: { id: string; url: string } | undefined;
  if (signatureFile) {
    try {
      signature = await uploadSignature(signatureFile, passer, {});
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Signature upload failed" },
        { status: 400 },
      );
    }
  }

  const application = await addApplication({
    passer_id: passer.passer_id,
    email: passer.email,
    program_code: passer.program_code,
    batch: passer.batch || "",
    testimonial: normalized.testimonial || "",
    details: normalized.details,
    signature,
    signatureConfirmed: normalized.signatureConfirmed,
    pictureConsent: normalized.pictureConsent,
  });

  // Do not upload a student PDF as a side effect of applying. Keep the existing
  // response shape; the student can explicitly preview or save it later.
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
  const { body, signatureFile } = await readApplicationRequest(request);
  const forbiddenField = findForbiddenEditField(body);
  if (forbiddenField) {
    return NextResponse.json(
      { error: "This application field cannot be edited by a student." },
      { status: 403 },
    );
  }
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const hasEditableValue =
    hasOwn(body, "testimonial") ||
    hasOwn(body, "signature_confirmed") ||
    hasOwn(body, "picture_consent") ||
    APPLICATION_DETAIL_KEYS.some((key) => hasOwn(body, key));
  if (!hasEditableValue) {
    return NextResponse.json(
      { error: "Provide at least one application value to update." },
      { status: 400 },
    );
  }
  const normalized = normalizeApplicationDetails(body);
  if (normalized.error) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  const applications = await listApplications();
  const payments = await listPayments();
  const application = selectStudentApplication(applications, payments, passer);
  if (!application) {
    return NextResponse.json({ error: "Apply first" }, { status: 404 });
  }
  const resumableLegacy = canResumeLegacyOnboarding(application, payments);
  if (isLegacyOnboardingIncomplete(application) && !resumableLegacy) {
    return NextResponse.json(
      { error: "This legacy application is locked and cannot be edited directly." },
      { status: 400 },
    );
  }
  if (resumableLegacy) {
    return NextResponse.json(
      { error: "Save your testimonial and picture consent through guided onboarding before finalizing." },
      { status: 400 },
    );
  }
  const draft = isDraftApplication(application);
  const fullForm = body.form_version === "full";
  const requiresFullForm =
    fullForm ||
    Boolean(signatureFile) ||
    hasOwn(body, "signature_confirmed") ||
    hasOwn(body, "picture_consent") ||
    APPLICATION_DETAIL_KEYS.some((key) => hasOwn(body, key));
  if (requiresFullForm && !fullForm) {
    return NextResponse.json(
      { error: "Use the full membership application form for these fields." },
      { status: 400 },
    );
  }
  if (draft && !fullForm) {
    return NextResponse.json(
      { error: "Complete the full membership application after uploading proof." },
      { status: 400 },
    );
  }
  if (!draft && !canEditApplication(application, payments)) {
    return NextResponse.json(
      {
        error:
          "This application is already approved or has proof awaiting review. Please wait for the admin decision.",
      },
      { status: 409 },
    );
  }
  if (draft) {
    const ownPayments = paymentsForApplication(payments, application.application_id);
    if (!ownPayments.some((payment) => payment.status.trim().toLowerCase() !== "rejected")) {
      return NextResponse.json(
        { error: "Upload proof of payment before submitting your membership application." },
        { status: 400 },
      );
    }
    const effectiveTestimonial = normalized.testimonial ?? application.testimonial;
    const effectiveConsent = normalizePictureConsent(
      normalized.pictureConsent ?? application.picture_consent,
    );
    if (!effectiveTestimonial?.trim()) {
      return NextResponse.json({ error: "Your testimonial is required." }, { status: 400 });
    }
    if (!effectiveConsent) {
      return NextResponse.json(
        { error: "Answer the picture posting question with YES or NO." },
        { status: 400 },
      );
    }
  }
  if (fullForm && normalized.signatureConfirmed !== true) {
    return NextResponse.json(
      { error: "Confirm that the enrollment signature will be used for your membership ID." },
      { status: 400 },
    );
  }
  if (fullForm && !signatureFile && !application.signature_drive_file_id) {
    return NextResponse.json({ error: "Upload your enrollment signature." }, { status: 400 });
  }

  let signature: { id: string; url: string } | undefined;
  if (signatureFile) {
    try {
      signature = await uploadSignature(signatureFile, passer, application);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Signature upload failed" },
        { status: 400 },
      );
    }
  }

  try {
    // Preserve the original testimonial-only service call for older clients
    // and for the existing audit/review tests.
    const testimonialOnly =
      hasOwn(body, "testimonial") &&
      !APPLICATION_DETAIL_KEYS.some((key) => hasOwn(body, key)) &&
      !hasOwn(body, "signature_confirmed") &&
      !signatureFile &&
      !fullForm;
    const updated = testimonialOnly
      ? await updateApplicationTestimonial(
          application.application_id,
          normalized.testimonial || "",
          passer.email,
        )
      : await updateApplicationDetails(
          application.application_id,
          {
            testimonial: normalized.testimonial,
            details: normalized.details,
            signature,
            signatureConfirmed: normalized.signatureConfirmed,
            pictureConsent: normalized.pictureConsent,
          },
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
