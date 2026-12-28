import { NextRequest, NextResponse } from "next/server";
import type { Session } from "next-auth";
import type { Application, Passer, Payment, Program } from "@/lib/types";
import { getSession } from "@/lib/session";
import {
  getApplicationById,
  getPasserByEmail,
  getPasserById,
  getPrograms,
  listPayments,
} from "@/lib/google/sheets";
import { ownsApplication } from "@/lib/workflow";
import { verifyCsrfRequest } from "@/lib/http-security";
import {
  buildMembershipApplicationPdf,
  membershipPdfFileName,
} from "@/lib/application-pdf";
import {
  applicationPdfPreviewUrl,
  saveApplicationPdfToDrive,
} from "@/lib/application-pdf-drive";

export const dynamic = "force-dynamic";

type PdfContext = {
  application: Application;
  passer: Passer;
  program?: Program;
  payment: Payment | null;
};

async function loadContext(
  applicationId: string,
  session: Session | null,
): Promise<{ context?: PdfContext; error?: NextResponse }> {
  if (!session?.user?.email || !session.user.role) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const application = await getApplicationById(applicationId);
  if (!application) {
    return { error: NextResponse.json({ error: "Application not found" }, { status: 404 }) };
  }
  let passer: Passer | null = null;
  if (session.user.role === "passer") {
    // Resolve the session owner first. A stale application email must never
    // override a different stable passer ID.
    passer = await getPasserByEmail(session.user.email);
    if (!passer || !ownsApplication(application, passer)) {
      return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    }
  } else if (session.user.role === "admin") {
    passer = application.passer_id
      ? await getPasserById(application.passer_id)
      : await getPasserByEmail(application.email);
    if (!passer) {
      return { error: NextResponse.json({ error: "Applicant not found" }, { status: 404 }) };
    }
  } else {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  if (application.status.trim().toLowerCase() === "draft") {
    return {
      error: NextResponse.json(
        { error: "The membership application is not submitted yet." },
        { status: 409 },
      ),
    };
  }

  const [programs, payments] = await Promise.all([getPrograms(), listPayments()]);
  const payment = [...payments]
    .reverse()
    .find((item) => item.application_id === application.application_id) || null;
  return {
    context: {
      application,
      passer,
      program: programs.find((program) => program.code === application.program_code),
      payment,
    },
  };
}

async function pdfBuffer(context: PdfContext): Promise<Buffer> {
  const { application, passer, program, payment } = context;
  return buildMembershipApplicationPdf({
    applicationId: application.application_id,
    fullName: passer.full_name,
    email: passer.email,
    programCode: application.program_code,
    programName: program?.display_name,
    batch: application.batch || passer.batch,
    status: application.status,
    appliedAt: application.applied_at,
    testimonial: application.testimonial,
    details: application,
    payment: payment || undefined,
    pictureConsent: application.picture_consent || "",
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const session = await getSession();
    const loaded = await loadContext(params.id, session);
    if (loaded.error) return loaded.error;
    const context = loaded.context!;
    const buffer = await pdfBuffer(context);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${membershipPdfFileName(params.id)}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "PDF could not be generated" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const session = await getSession();
    const loaded = await loadContext(params.id, session);
    if (loaded.error) return loaded.error;
    if (!verifyCsrfRequest(request)) {
      return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
    }
    const context = loaded.context!;
    const body = await request.json().catch(() => ({}));
    const result = await saveApplicationPdfToDrive(context, {
      force: body.force === true,
    });
    if (result.status === "not_configured") {
      return NextResponse.json(
        {
          error: "Drive destination is not configured. You can still preview the PDF.",
          previewUrl: applicationPdfPreviewUrl(params.id),
        },
        { status: 503 },
      );
    }
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "PDF could not be saved to Drive" },
      { status: 500 },
    );
  }
}
