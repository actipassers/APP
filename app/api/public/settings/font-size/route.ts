import { NextResponse } from "next/server";
import { getFontSize } from "@/lib/google/app-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(
      { fontSize: await getFontSize() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Font size is unavailable" }, { status: 503 });
  }
}
