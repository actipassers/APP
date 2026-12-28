export function formatTimestamp(value: string, fallback = "Not recorded"): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatActivityAction(action: string): string {
  const labels: Record<string, string> = {
    "application.submitted": "Application submitted",
    "application.updated": "Application updated",
    "application.resubmitted": "Application corrections resubmitted",
    "application.approved": "Application and proof approved",
    "application.corrections_requested": "Proof correction requested",
    "application.rejected": "Application correction requested",
    "application.tracking_updated": "Tracking details updated",
    "application.admin_overridden": "Admin details overridden",
    "application.draft_created": "Guided application started",
    "application.draft_updated": "Guided testimonial updated",
    "application.draft_resumed": "Legacy application resumed as a draft",
    "passer.admin_overridden": "Admin student details overridden",
    "payment.submitted": "Proof submitted",
    "payment.resubmitted": "Replacement proof submitted",
    "payment.approved": "Proof approved",
    "payment.rejected": "Proof returned for correction",
    "membership.activated": "Membership activated",
    "membership.renewed": "Membership renewed",
    "passer.name_corrected": "Name corrected",
    "passer.qr_revoked": "QR / public profile revoked",
  };
  if (labels[action]) return labels[action];
  return action
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
