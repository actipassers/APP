import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import {
  getMembershipByPasserId,
  getPasserById,
  getPrograms,
  getStudentPageById,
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
import StudentProfileView from "@/components/StudentProfileView";

export const dynamic = "force-dynamic";

export default async function PreviewStudentPage({
  params,
}: {
  params: { pageId: string };
}) {
  const session = await getSession();
  if (session?.user?.role !== "admin") redirect("/login");
  const page = await getStudentPageById(params.pageId, true);
  if (!page || page.status === "deleted") notFound();
  const passer = await getPasserById(page.passer_id);
  if (!passer) notFound();
  const programs = await getPrograms();

  const requestHeaders = headers();
  const host =
    requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") || "http";
  const base =
    process.env.PUBLIC_BASE_URL ||
    process.env.NEXTAUTH_URL ||
    (host ? `${protocol}://${host}` : "");
  const profileUrl = `${base.replace(/\/$/, "")}/p/${encodeURIComponent(passer.qr_token)}`;
  const qr = await qrDataUrl(profileUrl, {
    width: 320,
    margin: 2,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  const pagePasswordHash = await getPagePasswordHash(page.page_id);
  const membershipProtected = Boolean(pagePasswordHash);
  const membershipUnlocked = membershipProtected
    ? getPageAccess(page.page_id, pagePasswordHash)
    : false;
  const membershipLocked = membershipProtected && !membershipUnlocked;
  const membership = membershipLocked
    ? null
    : await getMembershipByPasserId(passer.passer_id, passer.email);
  const program = programs.find((item) => item.code === passer.program_code);

  return (
    <StudentProfileView
      passer={toPublicPasser(passer, !membershipLocked)}
      program={program ? toPublicProgram(program) : undefined}
      membership={toPublicMembership(membership)}
      page={toPublicStudentPage(page, !membershipLocked)}
      qr={qr}
      profileUrl={profileUrl}
      preview
      membershipProtected={membershipProtected}
      membershipUnlocked={membershipUnlocked}
    />
  );
}
