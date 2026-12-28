import type { Session } from "next-auth";
import type { Application, Passer, Program } from "./types";
import {
  getApplicationById,
  getPasserByEmail,
  getPasserById,
  getPrograms,
} from "./google/sheets";
import { ownsApplication } from "./workflow";

export type ApplicationAccessContext = {
  application: Application;
  passer: Passer;
  program?: Program;
};

export type ApplicationAccessResult =
  | { context: ApplicationAccessContext; error?: never }
  | { context?: never; error: { status: number; message: string } };

/** Resolve the session owner before trusting any application email or passer ID. */
export async function loadApplicationAccess(
  applicationId: string,
  session: Session | null,
): Promise<ApplicationAccessResult> {
  if (!session?.user?.email || !session.user.role) {
    return { error: { status: 401, message: "Unauthorized" } };
  }
  const application = await getApplicationById(applicationId);
  if (!application) {
    return { error: { status: 404, message: "Application not found" } };
  }

  let passer: Passer | null = null;
  if (session.user.role === "passer") {
    passer = await getPasserByEmail(session.user.email);
    if (!passer || !ownsApplication(application, passer)) {
      return { error: { status: 403, message: "Forbidden" } };
    }
  } else if (session.user.role === "admin") {
    passer = application.passer_id
      ? await getPasserById(application.passer_id)
      : await getPasserByEmail(application.email);
    if (!passer) {
      return { error: { status: 404, message: "Applicant not found" } };
    }
  } else {
    return { error: { status: 403, message: "Forbidden" } };
  }

  const programs = await getPrograms();
  return {
    context: {
      application,
      passer,
      program: programs.find((program) => program.code === application.program_code),
    },
  };
}
