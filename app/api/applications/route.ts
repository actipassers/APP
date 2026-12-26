import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  addApplication,
  listApplications,
} from "@/lib/google/sheets";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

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

  const existing = (await listApplications()).filter(
    (application) => application.email === passer.email,
  );
  if (existing.length > 0) {
    return NextResponse.json({ error: "Application already submitted" }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) || {};
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const testimonial = typeof body.testimonial === "string" ? body.testimonial.trim() : "";
  if (testimonial.length > 2000) {
    return NextResponse.json({ error: "Testimonial is too long" }, { status: 400 });
  }
  const application = await addApplication({
    passer_id: passer.passer_id,
    email: passer.email,
    program_code: passer.program_code,
    batch: passer.batch || "",
    testimonial,
  });

  return NextResponse.json({ application }, { status: 201 });
}
