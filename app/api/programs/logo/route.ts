import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getPrograms, listAdminEmails, upsertProgram } from "@/lib/google/sheets";
import { uploadToDrive } from "@/lib/google/drive";
import { verifyCsrfRequest } from "@/lib/http-security";
import {
  membershipImageExtension,
  partnerLogoFileName,
  validateMembershipImage,
} from "@/lib/membership-files";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid logo upload" }, { status: 400 });
  const code = String(form.get("code") || "").trim().toUpperCase();
  const programs = await getPrograms();
  if (!programs.some((program) => program.code === code)) {
    return NextResponse.json({ error: "Program not found" }, { status: 404 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose a partner logo." }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const validated = validateMembershipImage(buffer, file.type);
  if (validated.error || !validated.mime) {
    return NextResponse.json({ error: validated.error || "Invalid logo" }, { status: 400 });
  }

  try {
    const admins = await listAdminEmails().catch(() => []);
    const uploaded = await uploadToDrive(
      buffer,
      partnerLogoFileName(code, validated.mime),
      validated.mime,
      {
        programCode: code,
        batch: "Partner logos",
        viewerEmails: [session.user.email, ...admins],
        public: true,
      },
    );
    const updatedAt = new Date().toISOString();
    await upsertProgram(code, {
      logo_drive_file_id: uploaded.id,
      logo_file_url: uploaded.url,
      logo_updated_at: updatedAt,
      logo_updated_by: session.user.email.toLowerCase(),
    });
    revalidatePath("/admin/programs");
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    return NextResponse.json({
      ok: true,
      logo: {
        driveFileId: uploaded.id,
        fileUrl: uploaded.url,
        updatedAt,
        extension: membershipImageExtension(validated.mime),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Logo upload failed" },
      { status: 400 },
    );
  }
}
