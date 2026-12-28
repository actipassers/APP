import { readFile } from "fs/promises";
import path from "path";
import {
  PDFDocument,
  StandardFonts,
  clip,
  closePath,
  drawEllipsePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFImage,
  type PDFPage,
  type PDFFont,
} from "pdf-lib";
import { formatMembershipDate, isValidDateOnly } from "./membership";
import { splitFullName } from "./application-fields";
import { pdfSafeText } from "./application-pdf";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "public",
  "templates",
  "CFRS-MEMB-ID-YOUR LAST NAME.pdf",
);
const WHITE = rgb(1, 1, 1);
const DARK = rgb(0.08, 0.12, 0.16);
const MUTED = rgb(0.35, 0.40, 0.44);

export type MembershipIdPdfInput = {
  applicationId: string;
  membershipId: string;
  fullName: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  programCode: string;
  programName?: string;
  headingLabel?: string;
  validFrom: string;
  validUntil?: string;
  signature: { buffer: Buffer; mime: string };
  logo?: { buffer: Buffer; mime: string } | null;
};

export function resolveApplicantNames(input: {
  fullName: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
}): { firstName: string; middleName: string; lastName: string } {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const derived = splitFullName(fullName);
  return {
    firstName: input.firstName?.trim() || derived.firstName,
    middleName: input.middleName?.trim() || derived.middleName,
    lastName: input.lastName?.trim() || derived.lastName,
  };
}

export function membershipIdFileName(programCode: string, lastName: string): string {
  const program = pdfSafeText(programCode)
    .replace(/[^A-Za-z0-9_-]/g, "")
    .toUpperCase() || "MEMBERSHIP";
  const surname = pdfSafeText(lastName)
    .replace(/[\\/"\r\n]/g, "_")
    .replace(/[^\x20-\x7e]/g, "")
    .trim() || "APPLICANT";
  return `${program}-MEMB-ID-${surname}.pdf`;
}

function displayDate(value: string): string {
  return isValidDateOnly(value) ? formatMembershipDate(value) : value || "Not recorded";
}

function fitSize(text: string, font: PDFFont, maxWidth: number, initial: number): number {
  let size = initial;
  while (size > 6 && font.widthOfTextAtSize(pdfSafeText(text), size) > maxWidth) size -= 0.5;
  return size;
}

function drawFittedText(
  page: PDFPage,
  text: string,
  font: PDFFont,
  options: { x: number; y: number; maxWidth: number; size?: number; color?: typeof DARK },
) {
  const value = pdfSafeText(text) || "Not provided";
  const size = fitSize(value, font, options.maxWidth, options.size || 10);
  page.drawText(value, {
    x: options.x,
    y: options.y,
    size,
    font,
    color: options.color || DARK,
  });
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of pdfSafeText(text).split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawProgramHeading(page: PDFPage, text: string, font: PDFFont) {
  const value = pdfSafeText(text) || "Not provided";
  for (const size of [11, 10, 9, 8, 7, 6]) {
    const lines = wrapTextLines(value, font, size, 180);
    if (
      lines.length <= 2 &&
      lines.every((line) => font.widthOfTextAtSize(line, size) <= 180)
    ) {
      lines.forEach((line, index) => {
        page.drawText(line, {
          x: 96,
          y: 267 - index * (size + 4),
          size,
          font,
          color: DARK,
        });
      });
      return;
    }
  }
  // Very long custom headings remain complete, even if the result is small.
  drawFittedText(page, value, font, {
    x: 96, y: 267, maxWidth: 180, size: 6, color: DARK,
  });
}

/**
 * The CFRS artwork has diagonal border layers. Clip replacement masks to the
 * inner white area instead of painting over those layers. Coordinates are
 * measured from the supplied 1253.52 × 886.32 render of the 417.84 × 295.44 pt
 * source page, then scaled to the actual page.
 */
function pushInnerTemplateClip(page: PDFPage) {
  const scaleX = page.getWidth() / 417.84;
  const scaleY = page.getHeight() / 295.44;
  const point = (pixelX: number, pixelY: number): [number, number] => [
    (pixelX / 3) * scaleX,
    page.getHeight() - (pixelY / 3) * scaleY,
  ];
  const points = [
    point(330, 0),
    point(880, 0),
    point(980, 50),
    point(1006, 60),
    point(1253, 200),
    point(1253, 300),
    point(0, 300),
    point(0, 200),
  ];
  const operators = [pushGraphicsState()];
  points.forEach(([x, y], index) => {
    operators.push(index === 0 ? moveTo(x, y) : lineTo(x, y));
  });
  operators.push(closePath(), clip(), endPath());
  page.pushOperators(...operators);
}

function pushCircleClip(page: PDFPage, x: number, y: number, size: number) {
  page.pushOperators(
    pushGraphicsState(),
    ...drawEllipsePath({ x, y, xScale: size, yScale: size }),
    clip(),
    endPath(),
  );
}

async function embedImage(pdf: PDFDocument, image: { buffer: Buffer; mime: string }): Promise<PDFImage> {
  const mime = image.mime.split(";", 1)[0].trim().toLowerCase();
  if (mime === "image/png") return pdf.embedPng(image.buffer);
  if (mime === "image/jpeg" || mime === "image/jpg") return pdf.embedJpg(image.buffer);
  throw new Error("Membership ID images must be JPG or PNG.");
}

function drawContainedImage(
  page: PDFPage,
  image: PDFImage,
  box: { x: number; y: number; width: number; height: number },
) {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  });
}

/**
 * Fill the supplied CFRS professional-ID template without changing its source
 * asset. All dynamic values come from an approved, authenticated application.
 */
export async function buildMembershipIdPdf(input: MembershipIdPdfInput): Promise<Buffer> {
  const template = await readFile(TEMPLATE_PATH);
  const pdf = await PDFDocument.load(template, { updateMetadata: false });
  const page = pdf.getPage(0);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const names = resolveApplicantNames(input);

  pdf.setTitle(`Membership ID ${input.membershipId}`);
  pdf.setAuthor(input.headingLabel || input.programName || "ACTI");
  pdf.setSubject(`${input.programCode} membership identification card`);
  pdf.setCreator("ACTI Control Center");

  // Replace the original mark only within its circular bounds. The selected
  // program logo remains a separate asset from the applicant's signature.
  const logoCenter = { x: 58.5, y: 259.5, size: 25.5 };
  page.drawCircle({ ...logoCenter, color: WHITE });
  if (input.logo) {
    const logo = await embedImage(pdf, input.logo);
    pushCircleClip(page, logoCenter.x, logoCenter.y, logoCenter.size);
    drawContainedImage(page, logo, {
      x: logoCenter.x - logoCenter.size,
      y: logoCenter.y - logoCenter.size,
      width: logoCenter.size * 2,
      height: logoCenter.size * 2,
    });
    page.pushOperators(popGraphicsState());
  } else {
    page.drawCircle({
      ...logoCenter,
      borderColor: MUTED, borderWidth: 1, color: WHITE,
    });
    drawFittedText(page, input.programCode, bold, {
      x: 43, y: 255, maxWidth: 31, size: 9, color: MUTED,
    });
  }

  // Mask and redraw the heading/title only inside the template's inner white
  // region. In particular, do not paint a rectangle across the diagonal border.
  pushInnerTemplateClip(page);
  page.drawRectangle({ x: 92, y: 228, width: 278, height: 64, color: WHITE });
  page.drawRectangle({ x: 24, y: 202, width: 370, height: 28, color: WHITE });
  drawProgramHeading(
    page,
    input.headingLabel || input.programName || input.programCode,
    bold,
  );
  drawFittedText(page, input.programName || input.programCode, regular, {
    x: 96, y: 239, maxWidth: 250, size: 9, color: MUTED,
  });

  const title = "MEMBERSHIP IDENTIFICATION CARD";
  const titleSize = fitSize(title, bold, 350, 14);
  page.drawText(title, {
    x: (page.getWidth() - bold.widthOfTextAtSize(title, titleSize)) / 2,
    y: 211,
    size: titleSize,
    font: bold,
    color: DARK,
  });
  page.pushOperators(popGraphicsState());

  // Value baselines sit just above the template's existing ruled lines.
  drawFittedText(page, names.firstName, regular, { x: 88, y: 188, maxWidth: 300, size: 11 });
  drawFittedText(page, names.middleName || "—", regular, { x: 88, y: 172, maxWidth: 300, size: 11 });
  drawFittedText(page, names.lastName, regular, { x: 88, y: 156, maxWidth: 300, size: 11 });
  drawFittedText(page, displayDate(input.validFrom), regular, { x: 112, y: 143, maxWidth: 275, size: 10 });
  drawFittedText(page, input.membershipId, bold, { x: 142, y: 128, maxWidth: 245, size: 10 });

  // Clear the interior only; the original signature border remains visible.
  page.drawRectangle({ x: 25, y: 33, width: 365, height: 62, color: WHITE });
  const signature = await embedImage(pdf, input.signature);
  drawContainedImage(page, signature, { x: 40, y: 38, width: 338, height: 52 });

  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

