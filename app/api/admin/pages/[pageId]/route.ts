import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  deleteStudentPage,
  getPasserById,
  removePagePassword,
  setPagePassword,
  updateStudentPage,
  type StudentPagePatch,
} from "@/lib/google/sheets";
import type { StudentPage } from "@/lib/types";
import {
  isHoneypotTriggered,
  verifyCsrfRequest,
} from "@/lib/http-security";

export const dynamic = "force-dynamic";

async function revalidateStudentPage(page: StudentPage) {
  const passer = await getPasserById(page.passer_id);
  revalidatePath("/admin/pages");
  revalidatePath(`/admin/pages/${page.page_id}/edit`);
  revalidatePath(`/admin/pages/${page.page_id}/preview`);
  revalidatePath("/directory");
  if (passer) revalidatePath(`/p/${passer.qr_token}`);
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
    const page = await deleteStudentPage(params.pageId, session.user.email, {
      markFailed: body.markFailed === true,
      reason: typeof body.reason === "string" ? body.reason : undefined,
    });
    await revalidateStudentPage(page);
    return NextResponse.json({ ok: true, page });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not delete page" },
      { status: 400 },
    );
  }
}
