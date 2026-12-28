import { isValidDateOnly } from "./membership";
import type { PictureConsent } from "./types";
import { getLastName } from "./proof-upload";

export function splitFullName(fullName: string): {
  firstName: string;
  middleName: string;
  lastName: string;
} {
  const normalized = String(fullName || "").trim().replace(/\s+/g, " ");
  const tokens = normalized.split(" ").filter(Boolean);
  if (!tokens.length) return { firstName: "", middleName: "", lastName: "" };
  const firstName = tokens[0];
  const suffixes = new Set(["ii", "iii", "iv", "jr", "sr", "v"]);
  let coreEnd = tokens.length;
  while (
    coreEnd > 1 &&
    suffixes.has((tokens[coreEnd - 1] || "").toLowerCase().replace(/[.,]/g, ""))
  ) {
    coreEnd--;
  }
  const coreLastName = getLastName(tokens.slice(0, coreEnd).join(" "));
  const coreLastTokens = coreLastName.split(" ").filter(Boolean);
  const foundLastName = tokens.findIndex((_, index) =>
    index < coreEnd &&
    index + coreLastTokens.length <= coreEnd &&
    tokens.slice(index, index + coreLastTokens.length).join(" ") === coreLastName,
  );
  const lastNameStart = foundLastName >= 0
    ? foundLastName
    : Math.max(0, coreEnd - 1);
  return {
    firstName,
    middleName: tokens.slice(1, lastNameStart).join(" "),
    // Keep a suffix with the surname so it is not lost from either document.
    lastName: tokens.slice(lastNameStart).join(" "),
  };
}

export function normalizePictureConsent(value: unknown): PictureConsent | "" {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "yes" || normalized === "no" ? normalized : "";
}

/**
 * Fields transcribed from the supplied CFRS membership application reference
 * (image-107.png). Keep this list as the single source for forms, Sheet columns,
 * review views, and exports. New columns are appended by the Sheets adapter.
 */
export const APPLICATION_DETAIL_FIELDS = [
  { key: "first_name", label: "First name", section: "Personal information", maxLength: 100 },
  { key: "middle_name", label: "Middle name", section: "Personal information", maxLength: 100 },
  { key: "last_name", label: "Last name", section: "Personal information", maxLength: 100 },
  { key: "profession_title", label: "Profession / Title / Designation / Eligibility", section: "Personal information", maxLength: 200 },
  { key: "mailing_address", label: "Mailing address", section: "Personal information", maxLength: 500, multiline: true },
  { key: "postal_code", label: "Postal code", section: "Personal information", maxLength: 20 },
  { key: "date_of_birth", label: "Date of birth", section: "Personal information", maxLength: 10, inputType: "date" },
  { key: "gender", label: "Gender", section: "Personal information", maxLength: 50 },
  { key: "civil_status", label: "Civil status", section: "Personal information", maxLength: 50 },
  { key: "personal_email", label: "Personal email", section: "Personal information", maxLength: 254, inputType: "email" },
  { key: "mobile_number", label: "Mobile number", section: "Personal information", maxLength: 50, inputType: "tel" },
  { key: "university_college", label: "University / College", section: "Educational information", maxLength: 300 },
  { key: "school_address", label: "School address", section: "Educational information", maxLength: 500, multiline: true },
  { key: "course", label: "Course", section: "Educational information", maxLength: 300 },
  { key: "year_graduated", label: "Year graduated", section: "Educational information", maxLength: 4, inputMode: "numeric" },
  { key: "company_name", label: "Company name", section: "Employment information", maxLength: 300 },
  { key: "company_address", label: "Company address", section: "Employment information", maxLength: 500, multiline: true },
  { key: "company_postal_code", label: "Company postal code", section: "Employment information", maxLength: 20 },
  { key: "position", label: "Position", section: "Employment information", maxLength: 200 },
  { key: "date_of_appointment", label: "Date of appointment", section: "Employment information", maxLength: 10, inputType: "date" },
  { key: "company_email", label: "Company email", section: "Employment information", maxLength: 254, inputType: "email" },
  { key: "office_contact_number", label: "Office contact number", section: "Employment information", maxLength: 50, inputType: "tel" },
  { key: "date_accomplished", label: "Date accomplished", section: "Signature and certification", maxLength: 10, inputType: "date" },
] as const;

export type ApplicationDetailKey = (typeof APPLICATION_DETAIL_FIELDS)[number]["key"];
export type ApplicationDetails = Partial<Record<ApplicationDetailKey, string>>;
export type ApplicationDetailsPatch = Partial<Record<ApplicationDetailKey, string>>;

export const APPLICATION_DETAIL_KEYS = APPLICATION_DETAIL_FIELDS.map((field) => field.key) as ApplicationDetailKey[];

export function emptyApplicationDetails(): ApplicationDetails {
  return Object.fromEntries(APPLICATION_DETAIL_KEYS.map((key) => [key, ""])) as ApplicationDetails;
}

export function applicationDetailValue(
  application: object | null | undefined,
  key: ApplicationDetailKey,
): string {
  const value = (application as Record<string, unknown> | null | undefined)?.[key];
  return value == null ? "" : String(value);
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Validate only client-editable application data. Ownership, program, batch,
 * status, review, and payment fields never pass through this helper.
 */
export function normalizeApplicationDetails(
  body: Record<string, unknown>,
): {
  details: ApplicationDetailsPatch;
  testimonial?: string;
  signatureConfirmed?: boolean;
  pictureConsent?: PictureConsent;
  error?: string;
} {
  const details: ApplicationDetailsPatch = {};
  for (const field of APPLICATION_DETAIL_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field.key)) continue;
    const value = body[field.key];
    if (typeof value !== "string") {
      return { details, error: `${field.label} must be text.` };
    }
    const cleaned = value.trim();
    const inputType = "inputType" in field ? field.inputType : undefined;
    if (cleaned.length > field.maxLength) {
      return { details, error: `${field.label} is too long.` };
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(cleaned)) {
      return { details, error: `${field.label} contains invalid characters.` };
    }
    if (inputType === "date" && cleaned && !isValidDateOnly(cleaned)) {
      return { details, error: `${field.label} must be a valid date.` };
    }
    if (field.key === "year_graduated" && cleaned && !/^\d{4}$/.test(cleaned)) {
      return { details, error: "Year graduated must be a four-digit year." };
    }
    if (inputType === "email" && cleaned && !validEmail(cleaned)) {
      return { details, error: `${field.label} must be a valid email address.` };
    }
    details[field.key] = cleaned;
  }

  let testimonial: string | undefined;
  if (Object.prototype.hasOwnProperty.call(body, "testimonial")) {
    if (typeof body.testimonial !== "string") {
      return { details, error: "Testimonial must be text." };
    }
    testimonial = body.testimonial.trim();
    if (testimonial.length > 2000) {
      return { details, error: "Testimonial is too long" };
    }
  }

  let signatureConfirmed: boolean | undefined;
  if (Object.prototype.hasOwnProperty.call(body, "signature_confirmed")) {
    const value = body.signature_confirmed;
    if (typeof value !== "boolean" && value !== "true" && value !== "false") {
      return { details, error: "Signature confirmation must be true or false." };
    }
    signatureConfirmed = value === true || value === "true";
  }

  let pictureConsent: PictureConsent | undefined;
  if (Object.prototype.hasOwnProperty.call(body, "picture_consent")) {
    pictureConsent = normalizePictureConsent(body.picture_consent) || undefined;
    if (!pictureConsent) {
      return { details, error: "Picture posting consent must be YES or NO." };
    }
  }

  return { details, testimonial, signatureConfirmed, pictureConsent };
}

export const APPLICATION_PRIVACY_TEXT =
  "Upon signing this form, I agree that the personal information obtained from this application form entered and stored in within the Institute's authorized information and communication system and will be accessed by authorized personnel. The information obtained in this form shall only be used for the following purposes: announcement/promotions of events, programs, courses and other activities offered/organized by the Institute and its partners; activities pertaining to establishing relations with participants and members; sharing my information to our related affiliate companies or institutions; and retaining this information over a reasonable period for effective implementation, research analytics and management, without disclosing the participants/members information without my consent.";
