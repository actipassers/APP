import { getServerSession } from "next-auth";
import { authOptions } from "./google/auth";

export async function getSession() {
  const required = [
    "NEXTAUTH_SECRET",
    "NEXTAUTH_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ];
  if (required.some((name) => !process.env[name])) return null;

  try {
    return await getServerSession(authOptions);
  } catch (error) {
    console.error(
      "ACTI session lookup failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return null;
  }
}
