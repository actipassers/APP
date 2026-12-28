import { readFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { loadApplicationAccess } from "@/lib/application-access";
import {
  getMembershipByPasserId,
  listPayments,
} from "@/lib/google/sheets";
import { downloadDriveFile } from "@/lib/google/drive";
import { isApplicationApproved } from "@/lib/workflow";
import { validateMembershipImage } from "@/lib/membership-files";
import {
  buildMembershipIdPdf,
  membershipIdFileName,
  resolveApplicantNames,
} from "@/lib/membership-id-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const loaded = await loadApplicationAccess(params.id, await getSession());
    if (loaded.error) {
      return NextResponse.json({ error: loaded.error.message }, { status: loaded.error.status });
    }
    const { application, passer, program } = loaded.context;
    const payments = await listPayments();
    if (!isApplicationApproved(application, payments)) {
      return NextResponse.json(
        { error: "Membership ID is available after application approval." },
        { status: 409 },
      );
    }
    const membership = await getMembershipByPasserId(passer.passer_id, passer.email);
    if (!membership) {
      return NextResponse.json({ error: "Membership record not found" }, { status: 404 });
    }
    if (!application.signature_drive_file_id) {
      return NextResponse.json(
        { error: "An enrollment signature is required to generate the membership ID." },
        { status: 409 },
      );
    }

    const signatureFile = await downloadDriveFile(application.signature_drive_file_id);
    const signature = validateMembershipImage(signatureFile.buffer, signatureFile.mimeType);
    if (signature.error || !signature.mime) {
      return NextResponse.json({ error: signature.error || "Invalid signature" }, { status: 415 });
    }

    let logo: { buffer: Buffer; mime: string } | null = null;
    if (program?.logo_drive_file_id) {
      const logoFile = await downloadDriveFile(program.logo_drive_file_id);
      logo = { buffer: logoFile.buffer, mime: logoFile.mimeType };
    } else {
      // The existing ACTI mark is a fallback until an admin selects a partner
      // logo; the program heading still identifies the selected program.
      logo = {
        buffer: await readFile(path.join(process.cwd(), "public", "acti-logo.jpg")),
        mime: "image/jpeg",
      };
    }

    const names = resolveApplicantNames({
      fullName: passer.full_name,
      firstName: application.first_name,
      middleName: application.middle_name,
      lastName: application.last_name,
    });
    const buffer = await buildMembershipIdPdf({
      applicationId: application.application_id,
      membershipId: membership.membership_id,
      fullName: passer.full_name,
      ...names,
      programCode: application.program_code,
      programName: program?.display_name,
      headingLabel: program?.heading_label,
      validFrom: membership.valid_from,
      validUntil: membership.valid_until,
      signature: { buffer: signatureFile.buffer, mime: signature.mime },
      logo,
    });
    const fileName = membershipIdFileName(application.program_code, names.lastName);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Membership ID could not be generated" },
      { status: 500 },
    );
  }
}
