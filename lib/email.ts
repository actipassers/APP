export type MembershipEmailEvent =
  | "application.submitted"
  | "payment.submitted"
  | "payment.resubmitted"
  | "application.approved"
  | "application.corrections_requested"
  | "application.rejected"
  | "membership.renewed"
  | "tracking.updated";

export type MembershipEmailInput = {
  event: MembershipEmailEvent;
  to: string;
  fullName: string;
  applicationId: string;
  paymentId?: string;
  programCode?: string;
  batch?: string;
  note?: string;
  dashboardUrl?: string;
  membershipValidUntil?: string;
  trackingNumber?: string;
  trackingUrl?: string;
};

export type EmailSendResult = {
  status: "sent" | "skipped" | "failed";
  provider: string;
  error?: string;
};

function validEmail(value: string): boolean {
  return (
    value.length <= 254 &&
    /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value) &&
    !value.includes("..") &&
    !/[\r\n<>]/.test(value)
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] || character);
}

function dashboardLink(url: string | undefined): { text: string; html: string } {
  if (!url) return { text: "", html: "" };
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol)) return { text: "", html: "" };
    return {
      text: `Sign in to view your membership: ${parsed.toString()}`,
      html: `<p><a href="${escapeHtml(parsed.toString())}">Sign in to view your membership</a></p>`,
    };
  } catch {
    return { text: "", html: "" };
  }
}

function contentFor(input: MembershipEmailInput): { subject: string; text: string; html: string } {
  const name = input.fullName || "there";
  const details = [
    input.programCode ? `Program: ${input.programCode}` : "",
    input.batch ? `Batch: ${input.batch}` : "",
    input.applicationId ? `Application: ${input.applicationId}` : "",
  ].filter(Boolean).join("\n");
  const link = dashboardLink(input.dashboardUrl);
  let subject = "ACTI membership update";
  let message = "";

  switch (input.event) {
    case "application.submitted":
      subject = "We received your membership application";
      message = `We received your membership application. Next, upload your proof of payment from your dashboard.`;
      break;
    case "payment.submitted":
      subject = "Your proof of payment is under review";
      message = `We received your proof of payment. An administrator will review it and update your status here.`;
      break;
    case "payment.resubmitted":
      subject = "Your corrected proof was received";
      message = `We received your replacement proof of payment. It is waiting for administrator review.`;
      break;
    case "application.approved":
      subject = "Your application and proof were approved";
      message = `Your membership application and proof of payment were approved together. Your membership status and validity are now available in your dashboard.${input.membershipValidUntil ? ` Valid until: ${input.membershipValidUntil}.` : ""}`;
      break;
    case "application.corrections_requested":
      subject = "Please correct your proof of payment";
      message = `Your application is still active, but we need a corrected proof of payment. ${input.note || "Please upload a replacement proof."} You can edit your testimonial and upload a replacement from your dashboard.`;
      break;
    case "application.rejected":
      subject = "Your membership application needs corrections";
      message = `Your application needs corrections before it can be approved. ${input.note || "Please review the feedback in your dashboard."} You can edit the application and upload a replacement proof when requested.`;
      break;
    case "membership.renewed":
      subject = "Your membership validity was updated";
      message = `An administrator updated your membership validity.${input.membershipValidUntil ? ` Valid until: ${input.membershipValidUntil}.` : ""}`;
      break;
    case "tracking.updated":
      subject = input.trackingNumber ? `Tracking update: ${input.trackingNumber}` : "Your tracking details were updated";
      message = `Your tracking details were updated.`;
      break;
  }

  const note = input.note && input.event !== "application.corrections_requested" && input.event !== "application.rejected"
    ? `\nFeedback: ${input.note}`
    : "";
  const tracking = input.trackingNumber || input.trackingUrl
    ? `\nTracking number: ${input.trackingNumber || "Not provided"}\nTracking link: ${input.trackingUrl || "Not provided"}`
    : "";
  const text = `Hello ${name},\n\n${message}\n\n${details}${note}${tracking}\n\n${link.text}`.trim();
  const html = `<p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(message)}</p>${details ? `<p>${escapeHtml(details).replace(/\n/g, "<br>")}</p>` : ""}${note ? `<p><strong>Feedback:</strong> ${escapeHtml(input.note || "")}</p>` : ""}${tracking ? `<p>${escapeHtml(tracking).replace(/\n/g, "<br>")}</p>` : ""}${link.html}`;
  return { subject: subject.replace(/[\r\n]+/g, " "), text, html };
}

function relayUrl(): URL | null {
  const value = process.env.EMAIL_API_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Send through an administrator-configured HTTPS email relay. Keeping the relay
 * configurable avoids embedding provider credentials in the repository. If it
 * is not configured, the workflow still succeeds and records a skipped attempt.
 */
export async function sendMembershipEmail(
  input: MembershipEmailInput,
): Promise<EmailSendResult> {
  const recipient = input.to.trim().toLowerCase();
  const from = process.env.EMAIL_FROM?.trim() || "";
  const endpoint = relayUrl();
  const missing = [
    !endpoint ? "EMAIL_API_URL" : "",
    !from ? "EMAIL_FROM" : "",
  ].filter(Boolean);
  if (missing.length) {
    return {
      status: "skipped",
      provider: "https-email-relay",
      error: `Email not configured: ${missing.join(", ")}`,
    };
  }
  if (!validEmail(recipient) || !validEmail(from)) {
    return { status: "failed", provider: "https-email-relay", error: "Invalid sender or recipient email." };
  }

  const message = contentFor({ ...input, to: recipient });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(endpoint!, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.EMAIL_API_KEY?.trim()
          ? { Authorization: `Bearer ${process.env.EMAIL_API_KEY.trim()}` }
          : {}),
      },
      body: JSON.stringify({
        from,
        to: recipient,
        subject: message.subject,
        text: message.text,
        html: message.html,
        event: input.event,
        trackingNumber: input.trackingNumber || "",
        trackingUrl: input.trackingUrl || "",
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        status: "failed",
        provider: "https-email-relay",
        error: `Email relay returned HTTP ${response.status}.`,
      };
    }
    return { status: "sent", provider: "https-email-relay" };
  } catch (error) {
    return {
      status: "failed",
      provider: "https-email-relay",
      error: error instanceof Error && error.name === "AbortError"
        ? "Email relay timed out."
        : "Email relay could not be reached.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/** Exported for regression tests without making network requests. */
export function buildMembershipEmail(input: MembershipEmailInput) {
  return contentFor(input);
}
