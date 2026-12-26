import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readPublicSheet, addPassers } from "@/lib/google/sheets";
import { PROGRAMS } from "@/lib/programs";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

function resolveProgram(value: string) {
  const normalized = value.trim().toLowerCase();
  return PROGRAMS.find(
    (program) =>
      program.code.toLowerCase() === normalized ||
      program.display_name.toLowerCase() === normalized ||
      program.heading_label.toLowerCase() === normalized,
  );
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) || {};
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) {
    return NextResponse.json({ error: "Missing sheet URL" }, { status: 400 });
  }

  try {
    const { rows } = await readPublicSheet(url);
    const mapped = rows
      .map((row) => {
        const name = row["full name"] || row["name"] || row["full_name"] || "";
        const email = (row.email || "").trim().toLowerCase();
        const programValue =
          row.program || row.program_code || row["program code"] || "";
        const program = resolveProgram(programValue);
        const batch = (
          row.batch ||
          row.batch_name ||
          row["batch name"] ||
          row.batch_number ||
          row["batch number"] ||
          ""
        ).trim();
        return {
          full_name: name.trim(),
          email,
          program_code: program?.code || "",
          batch,
        };
      })
      .filter(
        (item) =>
          item.full_name &&
          item.program_code &&
          item.batch &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.email),
      );

    if (mapped.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid rows found. Use full name, email, program, and batch columns.",
        },
        { status: 400 },
      );
    }

    const result = await addPassers(mapped);
    return NextResponse.json({
      ...result,
      skipped: result.skipped + (rows.length - mapped.length),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Import failed." },
      { status: 400 },
    );
  }
}
