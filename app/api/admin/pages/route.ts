import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  createStudentPage,
  listStudentPages,
  setPagePassword,
  type StudentPagePatch,
} from "@/lib/google/sheets";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ pages: await listStudentPages() });
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const newPassword =
    typeof body.membership_password === "string" ? body.membership_password : "";
  if (newPassword && (newPassword.length < 8 || newPassword.length > 200)) {
    return NextResponse.json(
      { error: "Password must be between 8 and 200 characters." },
      { status: 400 },
    );
  }

  try {
    const page = await createStudentPage(
      body as StudentPagePatch & { passer_id: string },
      session.user.email,
    );
    if (newPassword) {
      await setPagePassword(page.page_id, newPassword, session.user.email);
    }
    return NextResponse.json({ page }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create page" },
      { status: 400 },
    );
  }
}
