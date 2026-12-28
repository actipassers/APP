import { NextResponse } from "next/server";
import {
  buildMembershipApplicationPdf,
  sampleMembershipApplicationPdfInput,
} from "@/lib/application-pdf";

export const dynamic = "force-dynamic";

export async function GET() {
  const buffer = await buildMembershipApplicationPdf(
    sampleMembershipApplicationPdfInput(),
  );
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="ACTI_Membership_Application_Sample.pdf"',
      "Content-Length": String(buffer.length),
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
