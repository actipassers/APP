import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      role?: "admin" | "passer" | null;
    };
  }
  interface User {
    role?: "admin" | "passer" | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    email?: string;
    role?: "admin" | "passer" | null;
  }
}
