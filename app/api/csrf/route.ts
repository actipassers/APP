import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { CSRF_COOKIE_NAME } from "@/lib/http-security";

export const dynamic = "force-dynamic";

export async function GET() {
  const token = randomBytes(32).toString("hex");
  const response = NextResponse.json({ token });
  response.cookies.set({
    name: CSRF_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return response;
}
