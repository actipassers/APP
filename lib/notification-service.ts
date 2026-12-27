import {
  sendMembershipEmail,
  type EmailSendResult,
  type MembershipEmailEvent,
  type MembershipEmailInput,
} from "./email";
import { writeNotificationLog } from "./google/sheets";

export type StudentNotificationInput = Omit<MembershipEmailInput, "event"> & {
  event: MembershipEmailEvent;
  entityType: "application" | "payment";
  entityId: string;
  passerId?: string;
};

export function membershipDashboardUrl(): string {
  return process.env.PUBLIC_BASE_URL || process.env.NEXTAUTH_URL || "";
}

/** Send best-effort email and keep a private delivery audit record. */
export async function notifyStudent(
  input: StudentNotificationInput,
): Promise<EmailSendResult> {
  let result: EmailSendResult;
  try {
    result = await sendMembershipEmail(input);
  } catch {
    result = {
      status: "failed",
      provider: "https-email-relay",
      error: "Email could not be sent.",
    };
  }
  try {
    await writeNotificationLog({
      entity_type: input.entityType,
      entity_id: input.entityId,
      passer_id: input.passerId,
      email: input.to,
      event: input.event,
      recipient: input.to,
      status: result.status,
      provider: result.provider,
      error: result.error,
    });
  } catch (error) {
    // A notification audit failure must not undo an already saved workflow.
    console.error(
      "ACTI notification audit failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
  }
  return result;
}
