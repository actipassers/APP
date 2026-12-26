import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getPrograms, upsertProgram } from "@/lib/google/sheets";
import { verifyCsrfRequest } from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ programs: await getPrograms() });
}

export async function PUT(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  if (typeof body.code !== "string" || !body.patch || typeof body.patch !== "object") {
    return NextResponse.json({ error: "Invalid program update" }, { status: 400 });
  }
  try {
    await upsertProgram(body.code, body.patch);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Update failed" },
      { status: 400 },
    );
  }
}
