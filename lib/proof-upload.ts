export interface ProofFileNameInput {
  fullName: string;
  programCode: string;
  batch: string;
  extension: string;
}

const SURNAME_PARTICLES = new Set([
  "da",
  "del",
  "dela",
  "de",
  "den",
  "der",
  "di",
  "du",
  "la",
  "las",
  "los",
  "san",
  "santa",
  "sto",
  "ten",
  "ter",
  "van",
  "von",
]);

const NAME_SUFFIXES = new Set(["ii", "iii", "iv", "jr", "sr", "v"]);

function normalizedNameToken(token: string): string {
  return token.toLowerCase().replace(/[.,]/g, "");
}

/**
 * Use the final name as the surname, while retaining common multi-word
 * surname particles such as "Dela Cruz" and "de la Cruz".
 */
export function getLastName(fullName: string): string {
  const tokens = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";

  let end = tokens.length;
  while (
    end > 1 &&
    NAME_SUFFIXES.has(normalizedNameToken(tokens[end - 1]))
  ) {
    end--;
  }

  let start = end - 1;
  while (
    start > 0 &&
    SURNAME_PARTICLES.has(normalizedNameToken(tokens[start - 1]))
  ) {
    start--;
  }
  return tokens.slice(start, end).join(" ");
}

/**
 * Drive folder names are single path components. Keep readable spaces and
 * case, but prevent slashes/control characters from creating nested paths.
 */
export function normalizeFolderComponent(value: string, label: string): string {
  const normalized = String(value || "")
    .normalize("NFKC")
    .trim()
    .replace(/[\/\\]/g, "-")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ");
  if (!normalized || normalized === "." || normalized === "..") {
    throw new Error(`${label} is required and must be a single folder name.`);
  }
  return normalized;
}

function filenameComponent(value: string, label: string): string {
  const normalized = normalizeFolderComponent(value, label);
  const cleaned = normalized
    .replace(/[^\p{L}\p{N} _.-]/gu, "")
    .trim()
    .replace(/^\.+/, "");
  if (!cleaned) throw new Error(`${label} must contain letters or numbers.`);
  return cleaned;
}

/** Build LASTNAME_PROGRAM_BATCH.ext without using email or a timestamp. */
export function buildProofFileName(input: ProofFileNameInput): string {
  const lastName = getLastName(input.fullName);
  if (!lastName) throw new Error("The passer's full name is required.");
  const extension = input.extension
    .trim()
    .replace(/^\./, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (!extension) throw new Error("A valid file extension is required.");

  const components = [
    filenameComponent(lastName.toUpperCase(), "Last name"),
    filenameComponent(input.programCode.toUpperCase(), "Program code"),
    filenameComponent(input.batch, "Batch"),
  ];
  return `${components.join("_")}.${extension}`;
}

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Detect the actual proof format instead of trusting the browser supplied
 * MIME type. This also prevents HTML or arbitrary bytes being labelled as an
 * image/PDF before they are sent to Drive.
 */
export function detectProofMimeType(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

/** Preserve a known upload extension, with a MIME-based safe fallback. */
export function getProofExtension(fileName: string, mime: string): string {
  const fromName = String(fileName || "").split(".").pop() || "";
  const normalized = fromName.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (["jpg", "jpeg", "png", "webp", "pdf"].includes(normalized)) {
    return normalized;
  }
  return MIME_EXTENSIONS[mime] || "bin";
}
