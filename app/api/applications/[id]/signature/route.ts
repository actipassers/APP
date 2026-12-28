import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { loadApplicationAccess } from "@/lib/application-access";
import { downloadDriveFile } from "@/lib/google/drive";
import { isDraftApplication } from "@/lib/workflow";

export const dynamic = "force-dynamic";

const SIGNATURE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const loaded = await loadApplicationAccess(params.id, await getSession());
    if (loaded.error) {
      return NextResponse.json({ error: loaded.error.message }, { status: loaded.error.status });
    }
    const { application } = loaded.context;
    if (isDraftApplication(application)) {
      return NextResponse.json(
        { error: "The enrollment signature is available after the application is submitted." },
        { status: 409 },
      );
    }
    if (!application.signature_drive_file_id) {
      return NextResponse.json({ error: "Signature not found" }, { status: 404 });
    }
    const file = await downloadDriveFile(application.signature_drive_file_id);
    const mimeType = file.mimeType.split(";", 1)[0].trim().toLowerCase();
    if (!SIGNATURE_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ error: "Unsupported signature type" }, { status: 415 });
    }
    const safeName = file.name
      .replace(/[\r\n"\\]/g, "_")
      .replace(/[^\x20-\x7e]/g, "_")
      .slice(0, 180) || "enrollment-signature";
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Content-Length": String(file.buffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Signature could not be loaded" }, { status: 404 });
  }
}
