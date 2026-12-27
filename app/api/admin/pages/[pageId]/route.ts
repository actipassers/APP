import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  deleteStudentPage,
  getPasserById,
  getStudentPageById,
  removePagePassword,
  setPagePassword,
  updateStudentPage,
  type StudentPagePatch,
} from "@/lib/google/sheets";
import type { Passer, StudentPage } from "@/lib/types";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

async function revalidateStudentPage(
  page: StudentPage,
  options: { passer?: Passer | null; qrToken?: string } = {},
) {
  const passer = options.passer === undefined
    ? await getPasserById(page.passer_id)
    : options.passer;
  const qrToken = options.qrToken === undefined
    ? passer?.qr_token || ""
    : options.qrToken;
  revalidatePath("/admin/pages");
  revalidatePath(`/admin/pages/${page.page_id}/edit`);
  revalidatePath(`/admin/pages/${page.page_id}/preview`);
  if (qrToken) revalidatePath(`/p/${qrToken}`);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { pageId: string } },
) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const newPassword =
    typeof body.membership_password === "string" ? body.membership_password : "";
  if (newPassword && (newPassword.length < 8 || newPassword.length > 200)) {
    return NextResponse.json(
      { error: "Password must be between 8 and 200 characters." },
      { status: 400 },
    );
  }

  try {
    const page = await updateStudentPage(
      params.pageId,
      body as StudentPagePatch,
      session.user.email,
    );
    if (body.remove_password === true) {
      await removePagePassword(page.page_id, session.user.email);
    } else if (newPassword) {
      await setPagePassword(page.page_id, newPassword, session.user.email);
    }
    await revalidateStudentPage(page);
    return NextResponse.json({ page });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update page" },
      { status: 400 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { pageId: string } },
) {
  const session = await getSession();
  if (session?.user?.role !== "admin" || !session.user.email) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!verifyCsrfRequest(request)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (isHoneypotTriggered(body.website)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (body.confirmDelete !== true || body.confirmationText !== "DELETE") {
    return NextResponse.json(
      { error: 'Type DELETE and confirm before deleting this page.' },
      { status: 400 },
    );
  }

  try {
    // Capture the existing public URL before a failed-student deletion clears
    // the passer's QR token. No post-delete Sheet read is needed for revalidation.
    const existingPage = await getStudentPageById(params.pageId);
    const previousPasser = existingPage
      ? await getPasserById(existingPage.passer_id)
      : null;
    const previousQrToken = previousPasser?.qr_token || "";
    const page = await deleteStudentPage(params.pageId, session.user.email, {
      markFailed: body.markFailed === true,
      reason: typeof body.reason === "string" ? body.reason : undefined,
    });
    await revalidateStudentPage(page, {
      passer: previousPasser,
      qrToken: previousQrToken,
    });
    if (body.markFailed === true) {
      revalidatePath("/dashboard");
      revalidatePath("/admin/monitoring");
    }
    return NextResponse.json({ ok: true, page });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not delete page" },
      { status: 400 },
    );
  }
}
