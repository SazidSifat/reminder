import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "./password";
import { checkLoginRateLimit, resetLoginRateLimit } from "./rate-limit";
import { logger } from "@/lib/logger";
import { authEdgeConfig } from "./auth.config";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authEdgeConfig,
  providers: [
    Credentials({
      name: "Admin Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email.trim().toLowerCase();
        const rateCheck = checkLoginRateLimit(`login:${email}`);
        if (!rateCheck.allowed) {
          logger.warn("Rate limit triggered for login attempt", { email });
          throw new Error("RATE_LIMITED");
        }

        const admin = await prisma.admin.findUnique({
          where: { email },
        });

        if (!admin) {
          return null;
        }

        const valid = await verifyPassword(parsed.data.password, admin.passwordHash);
        if (!valid) {
          return null;
        }

        resetLoginRateLimit(`login:${email}`);
        return {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: "ADMIN",
        };
      },
    }),
  ],
});
