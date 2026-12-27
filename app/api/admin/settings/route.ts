import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { verifyCsrfRequest } from "@/lib/http-security";
import {
  getFontSize,
  isAppDataConfigured,
  saveFontSize,
} from "@/lib/google/app-data";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await getSession();
  return session?.user?.role === "admin" ? session : null;
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    return NextResponse.json({
      fontSize: await getFontSize(),
      configured: isAppDataConfigured(),
    });
  } catch {
    return NextResponse.json({ error: "Settings are unavailable" }, { status: 503 });
  }
}

export async function PUT(request: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }
  if (!isAppDataConfigured()) {
    return NextResponse.json(
      { error: "A dedicated app-data Sheet must be configured first." },
      { status: 503 },
    );
  }
  const body = await request.json().catch(() => ({}));
  try {
    const fontSize = await saveFontSize(body.fontSize);
    return NextResponse.json({ ok: true, fontSize });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save setting" },
      { status: 400 },
    );
  }
}
