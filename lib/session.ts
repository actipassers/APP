import { getServerSession } from "next-auth";
import { authOptions } from "./google/auth";

export async function getSession() {
  const required = [
    "NEXTAUTH_SECRET",
    "NEXTAUTH_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    if (process.env.NODE_ENV === "production") {
      // Log variable names only; never log credentials or their values.
      console.error(`ACTI auth configuration missing: ${missing.join(", ")}`);
    }
    return null;
  }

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
