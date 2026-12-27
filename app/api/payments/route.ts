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
  getProofExtension,
  normalizeFolderComponent,
} from "@/lib/proof-upload";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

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

  const applications = (await listApplications()).filter(
    (application) => application.email === passer.email,
  );
  const application = applications.sort((a, b) =>
    b.applied_at.localeCompare(a.applied_at),
  )[0];
  if (!application) {
    return NextResponse.json({ error: "Apply first" }, { status: 400 });
  }
  const payments = await listPayments();
  const latestPayment = [...payments]
    .reverse()
    .find((payment) => payment.application_id === application.application_id);
  if (latestPayment && !["rejected"].includes(latestPayment.status)) {
    return NextResponse.json(
      { error: "A proof is already pending or approved" },
      { status: 400 },
    );
  }

  const form = await request.formData();
  if (isHoneypotTriggered(form.get("website"))) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No file" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File must be between 1 byte and 10 MB" }, { status: 400 });
  }
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Upload a JPG, PNG, WebP, or PDF" }, { status: 400 });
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
      extension: getProofExtension(file.name, file.type),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid proof details" },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const admins = await listAdminEmails();
  const { id, url } = await uploadToDrive(buffer, proofFileName, file.type, {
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
  });

  revalidatePath("/dashboard");
  revalidatePath("/admin/monitoring");
  return NextResponse.json({ payment }, { status: 201 });
}
