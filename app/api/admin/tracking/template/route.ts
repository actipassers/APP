import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** A synthetic template; it never reads or writes member records. */
export async function GET() {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const csv = [
    "application_id,email,passer_id,tracking_number,tracking_url,tracking_status",
    "A_example,student@example.invalid,P_example,TRACK123,https://courier.example/track/TRACK123,Out for delivery",
  ].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="acti-tracking-template.csv"',
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
