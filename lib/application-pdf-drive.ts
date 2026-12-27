import type { Application, Passer, Program } from "./types";
import {
  buildMembershipApplicationPdf,
  membershipPdfFileName,
} from "./application-pdf";
import {
  getApplicationDocument,
  isAppDataConfigured,
  recordApplicationDocument,
} from "./google/app-data";
import { listAdminEmails } from "./google/sheets";
import { uploadToDrive } from "./google/drive";

export type ApplicationPdfDriveResult = {
  status: "not_configured" | "saved";
  previewUrl: string;
  driveFileId?: string;
  driveUrl?: string;
  duplicate?: boolean;
  metadataSaved?: boolean;
};

export function applicationPdfPreviewUrl(applicationId: string): string {
  return `/api/applications/${encodeURIComponent(applicationId)}/pdf`;
}

/**
 * Save an application PDF only to an explicitly configured application-PDF
 * folder. No fallback to the proof folder or the master member Sheet.
 */
export async function saveApplicationPdfToDrive(
  input: {
    application: Application;
    passer: Passer;
    program?: Program;
  },
  options: { force?: boolean } = {},
): Promise<ApplicationPdfDriveResult> {
  const { application, passer, program } = input;
  const previewUrl = applicationPdfPreviewUrl(application.application_id);
  const folderId = process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID?.trim() || "";
  if (!folderId) return { status: "not_configured", previewUrl };

  // Reuse the recorded document when the dedicated app-data Sheet is available.
  const existing = options.force
    ? null
    : await getApplicationDocument(application.application_id);
  if (existing) {
    return {
      status: "saved",
      previewUrl,
      driveFileId: existing.drive_file_id,
      driveUrl:
        existing.file_url ||
        `https://drive.google.com/file/d/${existing.drive_file_id}/view`,
      duplicate: true,
      metadataSaved: true,
    };
  }

  const fileName = membershipPdfFileName(application.application_id);
  const buffer = await buildMembershipApplicationPdf({
    applicationId: application.application_id,
    fullName: passer.full_name,
    email: passer.email,
    programCode: application.program_code,
    programName: program?.display_name,
    batch: application.batch || passer.batch,
    status: application.status,
    appliedAt: application.applied_at,
    testimonial: application.testimonial,
  });
  const admins = await listAdminEmails();
  const uploaded = await uploadToDrive(buffer, fileName, "application/pdf", {
    programCode: application.program_code,
    batch: application.batch || passer.batch || "Unassigned",
    viewerEmails: [passer.email, ...admins],
    rootFolderId: folderId,
  });

  let metadataSaved = false;
  if (isAppDataConfigured()) {
    try {
      metadataSaved = await recordApplicationDocument({
        application,
        driveFileId: uploaded.id,
        fileUrl: uploaded.url,
        fileName,
      });
    } catch {
      // The Drive file exists. Return its URL instead of retrying and creating a
      // duplicate; the caller can show that metadata synchronization is pending.
      metadataSaved = false;
    }
  }

  return {
    status: "saved",
    previewUrl,
    driveFileId: uploaded.id,
    driveUrl: uploaded.url,
    metadataSaved,
  };
}
