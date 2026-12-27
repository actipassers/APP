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
    "payment.submitted": "Proof submitted",
    "payment.approved": "Payment approved",
    "payment.rejected": "Payment rejected",
    "membership.activated": "Membership activated",
    "membership.renewed": "Membership renewed",
    "passer.name_corrected": "Name corrected",
  };
  if (labels[action]) return labels[action];
  return action
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
