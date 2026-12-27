import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  addPassers,
  getPrograms,
  readPublicSheet,
} from "@/lib/google/sheets";
import { readPasserFile } from "@/lib/excel";
import {
  mapPasserRecords,
  tableToRecords,
} from "@/lib/passers-import";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let records: Record<string, unknown>[] = [];
    let source: "file" | "google_sheet" = "google_sheet";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      if (isHoneypotTriggered(form.get("website"))) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
      }
      const uploaded = form.get("file");
      const sheetUrl = String(form.get("url") || "").trim();
      if (uploaded && typeof uploaded !== "string") {
        if (sheetUrl) {
          return NextResponse.json(
            { error: "Choose either a file or a Google Sheet link, not both." },
            { status: 400 },
          );
        }
        if (uploaded.size === 0 || uploaded.size > MAX_IMPORT_BYTES) {
          return NextResponse.json(
            { error: "The import file must be between 1 byte and 5 MB." },
            { status: 400 },
          );
        }
        const buffer = Buffer.from(await uploaded.arrayBuffer());
        const values = await readPasserFile({
          buffer,
          fileName: uploaded.name,
          mimeType: uploaded.type,
        });
        if (values.length > MAX_IMPORT_ROWS + 1) {
          return NextResponse.json(
            { error: `Import at most ${MAX_IMPORT_ROWS} data rows at a time.` },
            { status: 400 },
          );
        }
        records = tableToRecords(values);
        source = "file";
      } else if (sheetUrl) {
        const sheet = await readPublicSheet(sheetUrl);
        records = sheet.rows;
      } else {
        return NextResponse.json(
          { error: "Choose an Excel/CSV file or paste a Google Sheet link." },
          { status: 400 },
        );
      }
    } else {
      const body = (await request.json().catch(() => ({}))) || {};
      if (isHoneypotTriggered(body.website)) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
      }
      const url = typeof body.url === "string" ? body.url.trim() : "";
      if (!url) {
        return NextResponse.json({ error: "Missing sheet URL" }, { status: 400 });
      }
      const sheet = await readPublicSheet(url);
      records = sheet.rows;
    }

    if (records.length > MAX_IMPORT_ROWS) {
      return NextResponse.json(
        { error: `Import at most ${MAX_IMPORT_ROWS} data rows at a time.` },
        { status: 400 },
      );
    }
    const programs = await getPrograms();
    const mapped = mapPasserRecords(records, programs);
    if (mapped.items.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid rows found. Use full name, email, program, and batch columns.",
          errors: mapped.errors,
        },
        { status: 400 },
      );
    }

    const result = await addPassers(mapped.items, {
      validProgramCodes: programs.map((program) => program.code),
    });
    return NextResponse.json({
      ...result,
      skipped: result.skipped + mapped.skipped,
      errors: mapped.errors,
      source,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Import failed." },
      { status: 400 },
    );
  }
}
