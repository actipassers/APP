import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  listApplications,
  listPayments,
  listAdminEmails,
  addPayment,
} from "@/lib/google/sheets";
import { uploadToDrive } from "@/lib/google/drive";
import {
  buildProofFileName,
  detectProofMimeType,
  getProofExtension,
  normalizeFolderComponent,
} from "@/lib/proof-upload";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";
import {
  membershipDashboardUrl,
  notifyStudent,
} from "@/lib/notification-service";
import {
  canResumeLegacyOnboarding,
  canUploadProof,
  isDraftApplication,
  isLegacyOnboardingIncomplete,
  latestPaymentForApplication,
  selectStudentApplication,
} from "@/lib/workflow";
import { isValidDateOnly } from "@/lib/membership";
import { normalizePictureConsent } from "@/lib/application-fields";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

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

  const applications = await listApplications();
  const payments = await listPayments();
  const application = selectStudentApplication(applications, payments, passer);
  if (!application) {
    return NextResponse.json({ error: "Apply first" }, { status: 400 });
  }
  const resumableLegacy = canResumeLegacyOnboarding(application, payments);
  if (
    isDraftApplication(application) &&
    (!application.testimonial.trim() || !normalizePictureConsent(application.picture_consent))
  ) {
    return NextResponse.json(
      { error: "Complete your testimonial and picture consent before uploading proof." },
      { status: 400 },
    );
  }
  if (isLegacyOnboardingIncomplete(application) && !resumableLegacy) {
    return NextResponse.json(
      { error: "This legacy application is locked and cannot accept proof." },
      { status: 400 },
    );
  }
  if (resumableLegacy) {
    return NextResponse.json(
      { error: "Save your testimonial and picture consent before uploading proof." },
      { status: 400 },
    );
  }
  const latestPayment = latestPaymentForApplication(payments, application.application_id);
  if (!canUploadProof(application, payments)) {
    return NextResponse.json(
      { error: "This application cannot accept another proof right now." },
      { status: 400 },
    );
  }
  const isResubmission = latestPayment?.status.toLowerCase() === "rejected";

  const form = await request.formData();
  if (isHoneypotTriggered(form.get("website"))) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const paymentDate = String(
    form.get("payment_date") || form.get("paymentDate") || "",
  ).trim();
  const paymentReference = String(
    form.get("payment_reference") || form.get("paymentReference") || "",
  ).trim();
  if (paymentDate && !isValidDateOnly(paymentDate)) {
    return NextResponse.json({ error: "Enter a valid payment date." }, { status: 400 });
  }
  if (paymentReference.length > 200 || /[\u0000-\u001f\u007f]/.test(paymentReference)) {
    return NextResponse.json({ error: "Enter a valid payment reference." }, { status: 400 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No file" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File must be between 1 byte and 10 MB" }, { status: 400 });
  }
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  const declaredMime = file.type.split(";", 1)[0].trim().toLowerCase();
  if (!allowedTypes.includes(declaredMime)) {
    return NextResponse.json({ error: "Upload a JPG, PNG, WebP, or PDF" }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectProofMimeType(buffer);
  if (!detectedMime || detectedMime !== declaredMime) {
    return NextResponse.json(
      { error: "The file content does not match its image or PDF format." },
      { status: 400 },
    );
  }

  // Prefer the passer's current batch, with the application batch as a
  // compatibility fallback for records created before batch was introduced.
  const batch =
    [passer.batch, application.batch]
      .map((value) => String(value || "").trim())
      .find(Boolean) || "";
  const programCode =
    [passer.program_code, application.program_code]
      .map((value) => String(value || "").trim())
      .find(Boolean) || "";
  if (!programCode || !batch) {
    return NextResponse.json(
      {
        error:
          "Your program and batch must be assigned before uploading proof. Please contact your administrator.",
      },
      { status: 400 },
    );
  }

  let driveProgramCode: string;
  let driveBatch: string;
  let proofFileName: string;
  try {
    driveProgramCode = normalizeFolderComponent(
      programCode,
      "Program code",
    ).toUpperCase();
    driveBatch = normalizeFolderComponent(batch, "Batch");
    proofFileName = buildProofFileName({
      fullName: passer.full_name,
      programCode: driveProgramCode,
      batch: driveBatch,
      extension: getProofExtension("", detectedMime),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid proof details" },
      { status: 400 },
    );
  }

  const admins = await listAdminEmails();
  const { id, url } = await uploadToDrive(buffer, proofFileName, detectedMime, {
    programCode: driveProgramCode,
    batch: driveBatch,
    viewerEmails: [passer.email, ...admins],
  });
  const payment = await addPayment({
    application_id: application.application_id,
    passer_id: passer.passer_id,
    email: passer.email,
    batch: driveBatch,
    drive_file_id: id,
    file_url: url,
    payment_date: paymentDate,
    payment_reference: paymentReference,
    resubmission: isResubmission,
  });
  const notification = await notifyStudent({
    event: isResubmission ? "payment.resubmitted" : "payment.submitted",
    entityType: "payment",
    entityId: payment.payment_id,
    passerId: passer.passer_id,
    to: passer.email,
    fullName: passer.full_name,
    applicationId: application.application_id,
    paymentId: payment.payment_id,
    programCode: programCode,
    batch: driveBatch,
    dashboardUrl: membershipDashboardUrl(),
  });

  revalidatePath("/dashboard");
  revalidatePath("/admin/monitoring");
  return NextResponse.json(
    { payment, notificationStatus: notification.status },
    { status: 201 },
  );
}
