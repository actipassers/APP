import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { APPLICATION_DETAIL_FIELDS, type ApplicationDetails } from "./application-fields";

export type MembershipApplicationPdfInput = {
  applicationId: string;
  fullName: string;
  email: string;
  programCode: string;
  programName?: string;
  batch?: string;
  status?: string;
  appliedAt?: string;
  testimonial?: string;
  /** Complete editable form values; omitted by legacy/sample callers. */
  details?: ApplicationDetails;
  /** Latest proof metadata for the corrected application record. */
  payment?: {
    payment_date?: string;
    payment_reference?: string;
    status?: string;
    batch?: string;
  };
  pictureConsent?: "yes" | "no" | "";
  sample?: boolean;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TEAL = rgb(14 / 255, 116 / 255, 144 / 255);
const DARK = rgb(15 / 255, 23 / 255, 42 / 255);
const MUTED = rgb(100 / 255, 116 / 255, 139 / 255);

/** Standard PDF fonts are WinAnsi; keep names readable without throwing on emoji/CJK. */
export function pdfSafeText(value: unknown): string {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .split("")
    .map((character) => {
      const code = character.codePointAt(0) || 0;
      return code <= 255 ? character : "?";
    })
    .join("");
}

export function membershipPdfFileName(applicationId: string): string {
  const id = pdfSafeText(applicationId)
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 48);
  return `ACTI_Membership_Application_${id || "application"}.pdf`;
}

function displayDate(value: string | undefined): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return pdfSafeText(value);
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "long",
    timeZone: "Asia/Manila",
  }).format(date);
}

function wrapText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const text = pdfSafeText(value);
  if (!text) return [""];
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    let fragment = "";
    for (const character of word) {
      const next = fragment + character;
      if (fragment && font.widthOfTextAtSize(next, size) > maxWidth) {
        lines.push(fragment);
        fragment = character;
      } else {
        fragment = next;
      }
    }
    line = fragment;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/**
 * Generate a clean application PDF without reading or uploading any Drive file.
 * The caller is responsible for authentication and ownership for non-sample PDFs.
 */
export async function buildMembershipApplicationPdf(
  input: MembershipApplicationPdfInput,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    input.sample
      ? "ACTI Membership Application — Sample"
      : `ACTI Membership Application ${input.applicationId}`,
  );
  pdf.setAuthor("ACTI Control Center");
  pdf.setSubject("Membership application");
  pdf.setCreator("ACTI Control Center");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  function newPage() {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  }

  function ensureSpace(height: number) {
    if (y - height < MARGIN) newPage();
  }

  function drawText(
    value: string,
    options: { size?: number; font?: PDFFont; color?: typeof DARK; gap?: number } = {},
  ) {
    const size = options.size || 10;
    const font = options.font || regular;
    const lines = wrapText(value, font, size, CONTENT_WIDTH);
    for (const line of lines) {
      ensureSpace(size + 5);
      page.drawText(line, {
        x: MARGIN,
        y: y - size,
        size,
        font,
        color: options.color || DARK,
      });
      y -= size + 4;
    }
    y -= options.gap ?? 5;
  }

  function drawLabelValue(label: string, value: string) {
    ensureSpace(34);
    page.drawText(pdfSafeText(label).toUpperCase(), {
      x: MARGIN,
      y: y - 9,
      size: 8,
      font: bold,
      color: MUTED,
    });
    y -= 16;
    drawText(value || "Not provided", { size: 11, gap: 8 });
  }

  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 112,
    width: PAGE_WIDTH,
    height: 112,
    color: TEAL,
  });
  page.drawText("ACTI.", {
    x: MARGIN,
    y: PAGE_HEIGHT - 55,
    size: 25,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText("CONTROL CENTER", {
    x: MARGIN,
    y: PAGE_HEIGHT - 76,
    size: 8,
    font: bold,
    color: rgb(0.85, 0.97, 0.98),
  });
  page.drawText("MEMBERSHIP APPLICATION", {
    x: MARGIN,
    y: PAGE_HEIGHT - 145,
    size: 20,
    font: bold,
    color: DARK,
  });
  y = PAGE_HEIGHT - 174;
  if (input.sample) {
    page.drawRectangle({
      x: MARGIN,
      y: y - 22,
      width: 174,
      height: 25,
      color: rgb(1, 0.96, 0.8),
      borderColor: rgb(0.85, 0.65, 0.2),
      borderWidth: 1,
    });
    page.drawText("SAMPLE — NOT A MEMBERSHIP ID", {
      x: MARGIN + 10,
      y: y - 14,
      size: 8,
      font: bold,
      color: rgb(0.45, 0.32, 0.05),
    });
    y -= 42;
  }

  drawLabelValue("Applicant name", input.fullName);
  drawLabelValue("Email address", input.email);
  drawLabelValue(
    "Program",
    [input.programName || input.programCode, input.programCode]
      .filter((value, index, values) => value && values.indexOf(value) === index)
      .join(" · "),
  );
  drawLabelValue("Batch", input.batch || "");
  drawLabelValue("Application ID", input.applicationId);
  drawLabelValue("Date applied", displayDate(input.appliedAt));
  if (!input.sample) drawLabelValue("Status", input.status || "pending");

  ensureSpace(30);
  y -= 8;
  page.drawText("TESTIMONIAL / APPLICATION NOTES", {
    x: MARGIN,
    y,
    size: 8,
    font: bold,
    color: MUTED,
  });
  y -= 18;
  drawText(
    input.testimonial ||
      (input.sample
        ? "This is a synthetic sample testimonial. Replace it with the applicant’s own experience."
        : "No testimonial provided."),
    { size: 10, gap: 12 },
  );

  if (input.details) {
    ensureSpace(30);
    y -= 8;
    page.drawText("APPLICATION DETAILS", {
      x: MARGIN,
      y,
      size: 8,
      font: bold,
      color: MUTED,
    });
    y -= 18;
    for (const field of APPLICATION_DETAIL_FIELDS) {
      drawLabelValue(field.label, input.details[field.key] || "Not provided");
    }
  }

  if (input.payment) {
    ensureSpace(30);
    y -= 8;
    page.drawText("PROOF OF PAYMENT", {
      x: MARGIN,
      y,
      size: 8,
      font: bold,
      color: MUTED,
    });
    y -= 18;
    drawLabelValue("Payment date", input.payment.payment_date || "Not provided");
    drawLabelValue("Payment reference", input.payment.payment_reference || "Not provided");
    drawLabelValue("Proof status", input.payment.status || "Not recorded");
    if (input.payment.batch) drawLabelValue("Payment batch", input.payment.batch);
  }

  if (input.pictureConsent) {
    ensureSpace(42);
    y -= 8;
    drawLabelValue(
      "Picture posting consent",
      input.pictureConsent === "yes"
        ? "YES — permission to use the testimonial picture for Facebook/Website posting."
        : "NO — do not use the testimonial picture for Facebook/Website posting.",
    );
  }

  ensureSpace(76);
  y -= 8;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 1,
    color: rgb(0.85, 0.9, 0.92),
  });
  y -= 20;
  drawText(
    input.sample
      ? "This sample is for layout preview only. It contains no real applicant or member data."
      : "I certify that the information provided in this application is true and complete.",
    { size: 9, color: MUTED, gap: 8 },
  );
  drawText(
    input.sample
      ? "ACTI Control Center · Synthetic sample"
      : `Application reference: ${input.applicationId}`,
    { size: 8, color: MUTED, gap: 0 },
  );

  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

export function sampleMembershipApplicationPdfInput(): MembershipApplicationPdfInput {
  return {
    applicationId: "SAMPLE-CFRS-001",
    fullName: "YOUR LAST NAME",
    email: "student@example.invalid",
    programCode: "CFRS",
    programName: "Certified Financial Reporting Specialist",
    batch: "SAMPLE BATCH",
    appliedAt: "2026-01-15T00:00:00.000Z",
    testimonial:
      "This synthetic testimonial shows where the applicant’s experience will appear in the final membership application PDF.",
    sample: true,
  };
}
