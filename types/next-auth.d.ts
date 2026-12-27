import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    /** Internal, non-enumerable server-side ID used for single-session checks. */
    sessionId?: string;
    user: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role?: "admin" | "passer" | null;
    };
  }
  interface User {
    role?: "admin" | "passer" | null;
    sessionId?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    email?: string;
    role?: "admin" | "passer" | null;
    sessionId?: string;
  }
}
