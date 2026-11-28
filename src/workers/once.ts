import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { runSchedulerOnce } from "@/modules/scheduler/service";

async function main() {
  const syncCalendar = process.argv.includes("--sync-calendar");
  const result = await runSchedulerOnce({ syncCalendar });
  logger.info("Single scheduler run completed", result);
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    logger.error("Single scheduler run failed", { error: err });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
