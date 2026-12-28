import { NextRequest, NextResponse } from "next/server";
import { getPrograms } from "@/lib/google/sheets";
import { downloadDriveFile } from "@/lib/google/drive";

export const dynamic = "force-dynamic";

const LOGO_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(
  _request: NextRequest,
  { params }: { params: { code: string } },
) {
  try {
    const code = params.code.trim().toUpperCase();
    const program = (await getPrograms()).find((item) => item.code === code);
    if (!program?.logo_drive_file_id) {
      return NextResponse.json({ error: "Logo not found" }, { status: 404 });
    }
    const file = await downloadDriveFile(program.logo_drive_file_id);
    const mimeType = file.mimeType.split(";", 1)[0].trim().toLowerCase();
    if (!LOGO_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ error: "Unsupported logo type" }, { status: 415 });
    }
    const safeName = file.name
      .replace(/[\r\n"\\]/g, "_")
      .replace(/[^\x20-\x7e]/g, "_")
      .slice(0, 180) || `${code}-logo`;
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Content-Length": String(file.buffer.length),
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Logo could not be loaded" }, { status: 404 });
  }
}
