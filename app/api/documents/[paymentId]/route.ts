import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getPaymentById } from "@/lib/google/sheets";
import { downloadDriveFile } from "@/lib/google/drive";
import {
  canAccessPaymentDocument,
  isAllowedDocumentMimeType,
} from "@/lib/documents";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { paymentId: string } },
) {
  const session = await getSession();
  if (!session?.user?.email || !session.user.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payment = await getPaymentById(params.paymentId);
  if (!payment) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }
  if (!canAccessPaymentDocument(payment, session.user.email, session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!payment.drive_file_id) {
    return NextResponse.json({ error: "Document not available" }, { status: 404 });
  }

  try {
    const file = await downloadDriveFile(payment.drive_file_id);
    const mimeType = file.mimeType.split(";", 1)[0].toLowerCase();
    if (!isAllowedDocumentMimeType(mimeType)) {
      return NextResponse.json({ error: "Unsupported document type" }, { status: 415 });
    }
    const safeName = file.name
      .replace(/[\r\n"\\]/g, "_")
      .replace(/[^\x20-\x7e]/g, "_")
      .slice(0, 180) || "proof";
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
    return NextResponse.json({ error: "Document could not be loaded" }, { status: 404 });
  }
}
