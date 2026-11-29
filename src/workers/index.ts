import cron from "node-cron";
import { WorkerStatus } from "@prisma/client";
import { getEnv, isTelegramLiveEnabled } from "@/lib/env";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { nowInTimezone } from "@/lib/timezone";
import { syncGregorianMonth } from "@/modules/calendar/service";
import {
  evaluateDueOccurrences,
  processPendingJobs,
  recoverAbandonedJobs,
  updateWorkerHeartbeat,
} from "@/modules/scheduler/service";
import { createGrammyBotInstance, getTelegramTransport } from "@/services/telegram/client";

const WORKER_ID = `daily-noor-worker-${process.pid}`;

async function main() {
  const env = getEnv();
  const transport = getTelegramTransport();
  let isShuttingDown = false;
  let schedulerRunning = false;

  logger.info("Starting Daily Noor worker", {
    workerId: WORKER_ID,
    telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
  });

  // Recover abandoned processing jobs from previous crashes/restarts
  await recoverAbandonedJobs();

  // Initial calendar sync for current & next month
  const syncCalendar = async () => {
    try {
      const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
      const tz = settings?.timezone || env.APP_TIMEZONE || "Asia/Dhaka";
      const local = nowInTimezone(tz);
      await syncGregorianMonth(local.year, local.month);
      const nextMonth = local.plus({ months: 1 });
      await syncGregorianMonth(nextMonth.year, nextMonth.month);
      logger.info("Periodic Islamic calendar sync complete");
    } catch (err) {
      logger.error("Periodic Islamic calendar sync failed", { error: err });
    }
  };

  await syncCalendar();

  // Start single grammY polling instance if live token is configured
  let bot: ReturnType<typeof createGrammyBotInstance> | null = null;
  if (isTelegramLiveEnabled()) {
    bot = createGrammyBotInstance(env.TELEGRAM_BOT_TOKEN);
    bot.api
      .setMyCommands([
        { command: "start", description: "Subscribe & open Surah List menu" },
        { command: "surahs", description: "Browse and play saved Surahs" },
        { command: "help", description: "Show bot commands" },
        { command: "stop", description: "Unsubscribe from reminders" },
      ])
      .catch((err) => logger.warn("Failed to set Telegram bot menu commands", { error: err }));

    bot.start({
      onStart: (botInfo) => {
        logger.info("Telegram bot polling started", { username: botInfo.username });
      },
    });
  } else {
    logger.info("Telegram bot running in MOCK mode (set TELEGRAM_MODE=live and TELEGRAM_BOT_TOKEN for live polling)");
  }

  const tickScheduler = async () => {
    if (schedulerRunning || isShuttingDown) return;
    schedulerRunning = true;
    try {
      const now = new Date();
      await evaluateDueOccurrences(now);
      await processPendingJobs(WORKER_ID, transport);
      const conn = await transport.testConnection();
      await updateWorkerHeartbeat({
        workerId: WORKER_ID,
        status: WorkerStatus.HEALTHY,
        telegramMode: conn.mode,
        telegramConnected: conn.connected,
        lastSchedulerRunAt: now,
      });
    } catch (err) {
      logger.error("Scheduler tick error", { error: err });
      await updateWorkerHeartbeat({
        workerId: WORKER_ID,
        status: WorkerStatus.DEGRADED,
        telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
        telegramConnected: false,
      }).catch(() => {});
    } finally {
      schedulerRunning = false;
    }
  };

  // Run immediately on boot so pending jobs resume right away
  await tickScheduler();

  // Check due schedules and pending jobs every minute
  const minuteTask = cron.schedule("* * * * *", () => {
    void tickScheduler();
  });

  // Sync Hijri calendar every 6 hours
  const calendarTask = cron.schedule("0 */6 * * *", () => {
    void syncCalendar();
  });

  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info("Shutting down worker", { signal });
    minuteTask.stop();
    calendarTask.stop();
    if (bot) {
      await bot.stop();
    }
    await updateWorkerHeartbeat({
      workerId: WORKER_ID,
      status: WorkerStatus.STOPPED,
      telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
      telegramConnected: false,
    }).catch(() => {});
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.error("Worker fatal error", { error: err });
  process.exit(1);
});
