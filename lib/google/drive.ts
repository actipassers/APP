import { google } from "googleapis";
import { getGoogleAuth } from "./sheets";
import { normalizeFolderComponent } from "../proof-upload";

type DriveClient = ReturnType<typeof google.drive>;

const FOLDER_MIME = "application/vnd.google-apps.folder";

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findFolder(
  drive: DriveClient,
  parentId: string,
  name: string,
): Promise<string | null> {
  const queryName = escapeDriveQuery(name);
  const queryParent = escapeDriveQuery(parentId);
  const res = await drive.files.list({
    q: `name = '${queryName}' and '${queryParent}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id,name)",
    pageSize: 1,
  });
  return res.data.files?.[0]?.id || null;
}

async function ensureFolder(
  drive: DriveClient,
  parentId: string,
  name: string,
): Promise<string> {
  const existing = await findFolder(drive, parentId, name);
  if (existing) return existing;

  const res = await drive.files.create({
    requestBody: {
      name,
      parents: [parentId],
      mimeType: FOLDER_MIME,
    },
    fields: "id",
  });
  if (!res.data.id) throw new Error(`Drive did not return a folder ID for ${name}.`);
  return res.data.id;
}

export interface ProofDriveOptions {
  programCode: string;
  batch: string;
  viewerEmails?: string[];
  /** Optional separate destination; never falls back to a member Sheet. */
  rootFolderId?: string;
  /** Public read access is reserved for non-sensitive partner logo assets. */
  public?: boolean;
}

export async function uploadToDrive(
  file: Buffer,
  name: string,
  mime: string,
  options: ProofDriveOptions,
): Promise<{ id: string; url: string }> {
  const rootFolder =
    options.rootFolderId?.trim() || process.env.GOOGLE_DRIVE_FOLDER_ID || "";
  if (!rootFolder) {
    throw new Error(
      options.rootFolderId
        ? "The application PDF Drive folder is not configured."
        : "GOOGLE_DRIVE_FOLDER_ID is not configured.",
    );
  }
  if (!name.trim()) throw new Error("A proof filename is required.");

  const programFolder = normalizeFolderComponent(
    options.programCode,
    "Program code",
  ).toUpperCase();
  const batchFolder = normalizeFolderComponent(options.batch, "Batch");
  const drive = google.drive({ version: "v3", auth: getGoogleAuth() });

  // Reuse existing folders and only create the missing program/batch path.
  // Existing flat uploads are deliberately left untouched.
  const programFolderId = await ensureFolder(drive, rootFolder, programFolder);
  const batchFolderId = await ensureFolder(drive, programFolderId, batchFolder);
  const res = await drive.files.create({
    requestBody: {
      name: name.trim(),
      parents: [batchFolderId],
      mimeType: mime,
    },
    media: { mimeType: mime, body: file },
    fields: "id,webViewLink",
  });
  const id = res.data.id;
  if (!id) throw new Error("Drive did not return a file ID.");

  // The service account owns the file. Share it with the uploader and admins
  // so the review link works without making payment proofs public.
  const viewers = Array.from(
    new Set(
      (options.viewerEmails || [])
        .map((email) => email.toLowerCase())
        .filter(Boolean),
    ),
  );
  await Promise.all(
    viewers.map((emailAddress) =>
      drive.permissions
        .create({
          fileId: id,
          requestBody: {
            type: "user",
            role: "reader",
            emailAddress,
          },
          fields: "id",
        })
        .catch(() => undefined),
    ),
  );
  if (options.public) {
    // Logos are public program assets. Proofs and signatures never set this
    // flag and remain shared only with their owner and administrators.
    await drive.permissions
      .create({
        fileId: id,
        requestBody: { type: "anyone", role: "reader" },
        fields: "id",
      })
      .catch(() => undefined);
  }

  return {
    id,
    url:
      res.data.webViewLink ||
      `https://drive.google.com/file/d/${id}/view?usp=sharing`,
  };
}

/**
 * Replace the contents of an existing private Drive file in place. Permissions
 * and folder placement are intentionally preserved; this never creates a new
 * proof, signature, or application PDF.
 */
export async function replaceDriveFile(
  fileId: string,
  file: Buffer,
  name: string,
  mime: string,
): Promise<{ id: string; url: string }> {
  if (!fileId.trim()) throw new Error("Drive file ID is required.");
  const drive = google.drive({ version: "v3", auth: getGoogleAuth() });
  const res = await drive.files.update({
    fileId,
    requestBody: { name: name.trim() },
    media: { mimeType: mime, body: file },
    fields: "id,webViewLink",
  });
  const id = res.data.id || fileId;
  return {
    id,
    url: res.data.webViewLink || `https://drive.google.com/file/d/${id}/view?usp=sharing`,
  };
}

/** Read a private Drive file for an authenticated same-origin document response. */
export async function downloadDriveFile(fileId: string): Promise<{
  buffer: Buffer;
  name: string;
  mimeType: string;
}> {
  if (!fileId.trim()) throw new Error("Drive file ID is required.");
  const drive = google.drive({ version: "v3", auth: getGoogleAuth() });
  const metadata = await drive.files.get({
    fileId,
    fields: "name,mimeType",
  });
  const response = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "arraybuffer" },
  );
  const data = response.data;
  const buffer = Buffer.isBuffer(data)
    ? data
    : typeof data === "string"
      ? Buffer.from(data)
      : Buffer.from(data as ArrayBuffer);
  return {
    buffer,
    name: metadata.data.name || `proof-${fileId}`,
    mimeType:
      metadata.data.mimeType ||
      response.headers["content-type"] ||
      "application/octet-stream",
  };
}
