import { prisma } from "@/lib/prisma";
import { hashPassword } from "./password";
import { logger } from "@/lib/logger";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error("ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.");
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("ADMIN_PASSWORD must be at least 8 characters long.");
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);

  const admin = await prisma.admin.upsert({
    where: { email },
    update: { passwordHash },
    create: {
      email,
      name: "Daily Noor Admin",
      passwordHash,
    },
  });

  logger.info("Admin account initialized", { adminId: admin.id, email: admin.email });
  console.log(`Admin initialized for ${admin.email} (id: ${admin.id})`);
}

main()
  .catch((err) => {
    logger.error("Failed to initialize admin", { error: err });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
