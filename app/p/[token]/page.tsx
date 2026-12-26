import { notFound } from "next/navigation";
import { headers } from "next/headers";
import {
  getPasserByToken,
  getPrograms,
  getMembershipByPasserId,
  getStudentPageByPasserId,
  getPagePasswordHash,
} from "@/lib/google/sheets";
import { getPageAccess } from "@/lib/page-access";
import {
  toPublicMembership,
  toPublicPasser,
  toPublicProgram,
  toPublicStudentPage,
} from "@/lib/public-profile";
import { qrDataUrl } from "@/lib/google/qr";
import GoogleSetupNotice from "@/components/GoogleSetupNotice";
import StudentProfileView from "@/components/StudentProfileView";
import type { Membership, Passer, Program, StudentPage } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PublicProfile({
  params,
}: {
  params: { token: string };
}) {
  let passer: Passer | null = null;
  let programs: Program[] = [];
  let membership: Membership | null = null;
  let page: StudentPage | null = null;
  let qr = "";
  let profileUrl = "";
  let loadFailed = false;

  try {
    passer = await getPasserByToken(params.token);
    if (passer) {
      [programs, page] = await Promise.all([
        getPrograms(),
        getStudentPageByPasserId(passer.passer_id, true),
      ]);
      const requestHeaders = headers();
      const host =
        requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
      const protocol = requestHeaders.get("x-forwarded-proto") || "http";
      const base =
        process.env.PUBLIC_BASE_URL ||
        process.env.NEXTAUTH_URL ||
        (host ? `${protocol}://${host}` : "");
      profileUrl = `${base.replace(/\/$/, "")}/p/${encodeURIComponent(passer.qr_token)}`;
      qr = await qrDataUrl(profileUrl, {
        width: 320,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
    }
  } catch {
    loadFailed = true;
  }

  if (loadFailed) {
    return <GoogleSetupNotice title="This profile is temporarily unavailable" />;
  }
  if (!passer) notFound();
  if (page?.status === "deleted") notFound();

  const publishedPage = page?.status === "published" ? page : null;
  let membershipProtected = false;
  let membershipUnlocked = false;

  try {
    const pagePasswordHash = publishedPage
      ? await getPagePasswordHash(publishedPage.page_id)
      : "";
    membershipProtected = Boolean(pagePasswordHash);
    membershipUnlocked =
      publishedPage && membershipProtected
        ? getPageAccess(publishedPage.page_id, pagePasswordHash)
        : false;

    // Do not read or serialize membership data while the public page is locked.
    if (!membershipProtected || membershipUnlocked) {
      membership = await getMembershipByPasserId(passer.passer_id);
    }
  } catch {
    return <GoogleSetupNotice title="This profile is temporarily unavailable" />;
  }

  const membershipLocked = membershipProtected && !membershipUnlocked;
  const program = programs.find((item) => item.code === passer.program_code);

  return (
    <StudentProfileView
      passer={toPublicPasser(passer, !membershipLocked)}
      program={program ? toPublicProgram(program) : undefined}
      membership={toPublicMembership(membership)}
      page={publishedPage ? toPublicStudentPage(publishedPage, !membershipLocked) : null}
      qr={qr}
      profileUrl={profileUrl}
      membershipProtected={membershipProtected}
      membershipUnlocked={membershipUnlocked}
    />
  );
}
