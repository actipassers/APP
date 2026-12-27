import type { Program } from "./types";

export type PasserImportItem = {
  full_name: string;
  email: string;
  program_code: string;
  batch: string;
};

export type PasserImportResult = {
  items: PasserImportItem[];
  skipped: number;
  errors: string[];
};

function normalizeKey(value: unknown): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeProgram(value: unknown): string {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function tableToRecords(values: unknown[][]): Record<string, unknown>[] {
  if (!values.length) return [];
  const headers = values[0].map((header, index) =>
    normalizeKey(header) || `column_${index + 1}`,
  );
  return values
    .slice(1)
    .filter((row) => row.some((cell) => String(cell ?? "").trim()))
    .map((row) => {
      const record: Record<string, unknown> = {};
      headers.forEach((header, index) => {
        record[header] = row[index] ?? "";
      });
      return record;
    });
}

function field(record: Record<string, unknown>, ...names: string[]): unknown {
  const normalized: Record<string, unknown> = {};
  Object.entries(record).forEach(([key, value]) => {
    normalized[normalizeKey(key)] = value;
  });
  for (const name of names) {
    const value = normalized[normalizeKey(name)];
    if (value != null && String(value).trim()) return value;
  }
  return "";
}

export function resolvePasserProgram(
  value: unknown,
  programs: Program[],
): Program | undefined {
  const normalized = normalizeProgram(value);
  return programs.find((program) =>
    [program.code, program.display_name, program.heading_label].some(
      (candidate) => normalizeProgram(candidate) === normalized,
    ),
  );
}

/** Map both Google Sheet rows and uploaded XLSX/CSV rows through one validator. */
export function mapPasserRecords(
  records: Record<string, unknown>[],
  programs: Program[],
): PasserImportResult {
  const items: PasserImportItem[] = [];
  const errors: string[] = [];
  let skipped = 0;

  records.forEach((record, index) => {
    const rowNumber = index + 2;
    const fullName = String(field(record, "full name", "name", "full_name") || "")
      .trim()
      .replace(/\s+/g, " ");
    const email = String(field(record, "email", "email address") || "")
      .trim()
      .toLowerCase();
    const programValue = field(record, "program", "program code", "program_code");
    const program = resolvePasserProgram(programValue, programs);
    const batch = String(
      field(
        record,
        "batch",
        "batch name",
        "batch number",
        "batch_name",
        "batch_number",
      ) || "",
    ).trim();
    const missing: string[] = [];
    if (!fullName) missing.push("full name");
    if (!email) missing.push("email");
    if (!program) missing.push("valid program");
    if (!batch) missing.push("batch");
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      /[\u0000-\u001f\u007f]/.test(email)
    ) {
      missing.push("valid email");
    }
    if (fullName.length > 200 || /[\u0000-\u001f\u007f]/.test(fullName)) {
      missing.push("valid full name");
    }
    if (batch.length > 100 || /[\u0000-\u001f\u007f]/.test(batch)) {
      missing.push("valid batch");
    }
    if (missing.length) {
      skipped += 1;
      if (errors.length < 10) {
        errors.push(`Row ${rowNumber}: ${missing.join(", ")}`);
      }
      return;
    }
    items.push({
      full_name: fullName,
      email,
      program_code: program!.code.toUpperCase(),
      batch,
    });
  });

  return { items, skipped, errors };
}
