import type { NextAuthConfig } from "next-auth";

export const authEdgeConfig: NextAuthConfig = {
  trustHost: true,
  useSecureCookies: process.env.APP_URL?.startsWith("https://") === true,
  secret: process.env.AUTH_SECRET || "dev-daily-noor-secret-key-32-chars-minimum-123456",
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = "ADMIN";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = String(token.id ?? token.sub ?? "");
      }
      return session;
    },
  },
};
