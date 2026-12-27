import { randomUUID } from "crypto";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { getAuthErrorDetails } from "../auth-utils";
import { getPasserByEmail, isAdminEmail } from "./sheets";
import {
  isAppDataConfigured,
  registerSession,
  revokeSession,
} from "./app-data";

async function roleFor(email: string): Promise<"admin" | "passer" | null> {
  if (await isAdminEmail(email)) return "admin";
  if (await getPasserByEmail(email)) return "passer";
  return null;
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login", error: "/login" },
  logger: {
    error(code, metadata) {
      // NextAuth metadata can contain request details; log only safe fields.
      console.error("ACTI NextAuth error", {
        code,
        ...getAuthErrorDetails(metadata),
      });
    },
    warn(code) {
      console.warn("ACTI NextAuth warning", { code });
    },
    // Do not enable debug output: it can include OAuth URLs and cookies.
    debug() {},
  },
  events: {
    async signOut({ token }) {
      if (!isAppDataConfigured() || !token?.email || !token?.sessionId) return;
      try {
        await revokeSession(token.email, token.sessionId);
      } catch {
        console.error("ACTI session revocation failed");
      }
    },
  },
  callbacks: {
    async signIn({ user }) {
      const email = user.email;
      if (!email) return false;
      try {
        const role = await roleFor(email);
        if (!role) return false;
        user.role = role;
        if (isAppDataConfigured()) {
          const sessionId = randomUUID();
          try {
            await registerSession(email, sessionId);
            user.sessionId = sessionId;
          } catch {
            // Fail closed when the dedicated session store cannot be written.
            console.error("ACTI session registry write failed");
            return false;
          }
        }
        return true;
      } catch (error) {
        // Missing credentials or an unreachable sheet must not grant access.
        // Log only the error message so runtime diagnosis does not expose secrets.
        console.error(
          "ACTI sign-in role lookup failed:",
          error instanceof Error ? error.message : "Unknown error",
        );
        return false;
      }
    },
    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email;
        if (user.role) token.role = user.role;
        if (user.sessionId) token.sessionId = user.sessionId;
        else delete token.sessionId;
      }
      if (token.email && !token.role) {
        try {
          token.role = await roleFor(token.email);
        } catch (error) {
          console.error(
            "ACTI session role lookup failed:",
            error instanceof Error ? error.message : "Unknown error",
          );
          token.role = null;
        }
      }
      return token;
    },
    async session({ session, token }) {
      // Keep the internal ID available to getServerSession, but omit it from
      // NextAuth's JSON response to /api/auth/session.
      Object.defineProperty(session, "sessionId", {
        value: token.sessionId,
        enumerable: false,
        configurable: true,
        writable: true,
      });
      if (session.user) {
        session.user.email = (token.email as string) ?? session.user.email;
        session.user.role = (token.role as "admin" | "passer" | null) ?? null;
      }
      return session;
    },
  },
};
