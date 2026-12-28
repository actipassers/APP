import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  addApplication,
  getPasserByEmail,
  listApplications,
  listPayments,
  updateApplicationDraft,
} from "@/lib/google/sheets";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";
import { normalizeApplicationDetails } from "@/lib/application-fields";
import {
  canResumeLegacyOnboarding,
  isDraftApplication,
  isLegacyOnboardingIncomplete,
  ownsApplication,
  selectStudentApplication,
} from "@/lib/workflow";

export const dynamic = "force-dynamic";

const EDITABLE_KEYS = new Set(["website", "testimonial", "picture_consent"]);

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

  const parsed = await request.json().catch(() => null);
  const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {};
  const forbidden = Object.keys(body).find((key) => !EDITABLE_KEYS.has(key));
  if (forbidden) {
    return NextResponse.json({ error: "Invalid testimonial field" }, { status: 400 });
  }
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const normalized = normalizeApplicationDetails(body);
  if (normalized.error) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }
  const testimonial = normalized.testimonial?.trim() || "";
  if (!testimonial) {
    return NextResponse.json({ error: "Write your testimonial before continuing." }, { status: 400 });
  }
  const pictureConsent = normalized.pictureConsent;
  if (!pictureConsent) {
    return NextResponse.json({ error: "Answer the picture posting question with YES or NO." }, { status: 400 });
  }

  const applications = await listApplications();
  const owned = applications.filter((application) =>
    ownsApplication(application, passer),
  );
  const nonDraft = owned.filter((application) => !isDraftApplication(application));
  const payments = nonDraft.some(isLegacyOnboardingIncomplete)
    ? await listPayments()
    : [];
  const selected = selectStudentApplication(applications, payments, passer);
  const resumable = selected && (
    isDraftApplication(selected) || canResumeLegacyOnboarding(selected, payments)
  ) ? selected : null;
  if (selected && !resumable) {
    return NextResponse.json(
      { error: "Your membership application has already been submitted." },
      { status: 400 },
    );
  }

  try {
    const application = resumable
      ? await updateApplicationDraft(
          resumable.application_id,
          { testimonial, pictureConsent },
          passer.email,
        )
      : await addApplication({
          passer_id: passer.passer_id,
          email: passer.email,
          program_code: passer.program_code,
          batch: passer.batch || "",
          testimonial,
          pictureConsent,
          draft: true,
        });
    revalidatePath("/dashboard");
    revalidatePath("/admin/monitoring");
    return NextResponse.json({ application }, { status: resumable ? 200 : 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save testimonial" },
      { status: 400 },
    );
  }
}
