import { notFound } from "next/navigation";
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
  toQrMembershipSummary,
  toQrProfilePage,
  toQrProfilePasser,
} from "@/lib/public-profile";
import GoogleSetupNotice from "@/components/GoogleSetupNotice";
import QrProfileView from "@/components/QrProfileView";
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
  let loadFailed = false;

  try {
    passer = await getPasserByToken(params.token);
    if (passer) {
      [programs, page] = await Promise.all([
        getPrograms(),
        getStudentPageByPasserId(passer.passer_id, true),
      ]);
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

    // Read the record server-side for the public validity summary. While
    // locked, only that summary is serialized; full membership details stay private.
    membership = await getMembershipByPasserId(passer.passer_id, passer.email);
  } catch {
    return <GoogleSetupNotice title="This profile is temporarily unavailable" />;
  }

  const membershipLocked = membershipProtected && !membershipUnlocked;
  const canShowMembershipDetails = Boolean(publishedPage) && !membershipLocked;
  const program = programs.find((item) => item.code === passer.program_code);

  return (
    <QrProfileView
      passer={toQrProfilePasser(passer)}
      programColor={program?.theme_color}
      membership={canShowMembershipDetails ? toPublicMembership(membership) : null}
      membershipSummary={toQrMembershipSummary(membership)}
      page={publishedPage ? toQrProfilePage(publishedPage, canShowMembershipDetails) : null}
      membershipProtected={membershipProtected}
      membershipUnlocked={membershipUnlocked}
    />
  );
}
