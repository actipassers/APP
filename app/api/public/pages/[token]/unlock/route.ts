import { NextRequest, NextResponse } from "next/server";
import {
  getPasserByToken,
  getPagePasswordHash,
  getStudentPageByPasserId,
} from "@/lib/google/sheets";
import { verifyPassword } from "@/lib/password";
import {
  PAGE_ACCESS_TTL_SECONDS,
  pageAccessCookieName,
  signPageAccess,
} from "@/lib/page-access";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) {
    return NextResponse.json({ error: "Password is required." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json(
      { error: "Password must be between 8 and 200 characters." },
      { status: 400 },
    );
  }

  try {
    const passer = await getPasserByToken(params.token);
    if (!passer) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const page = await getStudentPageByPasserId(passer.passer_id, true);
    if (!page || page.status !== "published") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const passwordHash = await getPagePasswordHash(page.page_id);
    if (!passwordHash) {
      return NextResponse.json(
        { error: "Password protection is not enabled." },
        { status: 400 },
      );
    }
    if (!verifyPassword(password, passwordHash)) {
      return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: pageAccessCookieName(page.page_id),
      value: signPageAccess(page.page_id, passwordHash),
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: PAGE_ACCESS_TTL_SECONDS,
    });
    return response;
  } catch {
    // Do not return internal Sheets or configuration errors to the browser.
    return NextResponse.json(
      { error: "Could not unlock page." },
      { status: 400 },
    );
  }
}
