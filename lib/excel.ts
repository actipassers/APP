import ExcelJS from "exceljs";
import { parse } from "csv-parse/sync";
import {
  monitoringExportRow,
  type MonitorRowData,
} from "./monitoring";

const EXPORT_HEADERS = [
  "Full name",
  "Email",
  "Program",
  "Batch",
  "Workflow status",
  "Application status",
  "Proof status",
  "Applied at",
  "Reviewed at",
  "Reviewed by",
  "Correction scope",
  "Review feedback",
  "Tracking status",
  "Tracking number",
  "Tracking URL",
  "Testimonial",
] as const;

function cleanText(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(cleanText).filter(Boolean).join("");
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("richText" in record && Array.isArray(record.richText)) {
      return cleanText(record.richText);
    }
    if ("text" in record) return cleanText(record.text);
    if ("result" in record) return cleanText(record.result);
  }
  return "";
}

/** Prevent spreadsheet programs from interpreting imported/exported text as formulas. */
function safeCellText(value: unknown): string {
  const text = cleanText(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

/** Create a real XLSX file, not a CSV with an Excel filename. */
export async function createMonitoringExcel(
  rows: MonitorRowData[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ACTI Membership";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Applications", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = EXPORT_HEADERS.map((header) => ({
    header,
    key: header,
    width: header === "Testimonial" || header === "Review feedback" ? 45 : 22,
  }));
  sheet.getRow(1).font = { bold: true, color: { argb: "FF0F766E" } };
  sheet.getRow(1).height = 24;
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: EXPORT_HEADERS.length },
  };

  for (const row of rows) {
    const record = monitoringExportRow(row) as Record<string, string>;
    sheet.addRow(EXPORT_HEADERS.map((header) => safeCellText(record[header] || "")));
  }
  sheet.eachRow((row) => {
    row.alignment = { vertical: "top", wrapText: true };
  });
  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}

async function readXlsxRows(buffer: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("The Excel file does not contain a worksheet.");
  const values: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let column = 1; column <= row.cellCount; column += 1) {
      cells.push(cleanText(row.getCell(column).text));
    }
    if (cells.some((cell) => cell.trim())) values.push(cells);
  });
  return values;
}

/** Read the first worksheet or CSV without executing spreadsheet formulas. */
export async function readPasserFile(input: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
}): Promise<string[][]> {
  const fileName = input.fileName.toLowerCase();
  const mimeType = input.mimeType?.toLowerCase() || "";
  if (fileName.endsWith(".xls")) {
    throw new Error("Legacy .xls files are not supported. Save the file as .xlsx or .csv.");
  }
  const isCsv =
    fileName.endsWith(".csv") ||
    (!fileName.endsWith(".xlsx") && mimeType.includes("text/csv"));
  if (isCsv) {
    const values = parse(input.buffer.toString("utf8"), {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as string[][];
    return values.filter((row) => row.some((cell) => String(cell).trim()));
  }
  if (!fileName.endsWith(".xlsx")) {
    throw new Error("Upload an .xlsx Excel file or a .csv file.");
  }
  return readXlsxRows(input.buffer);
}
