import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { isTelegramLiveEnabled } from "@/lib/env";

export async function GET() {
  try {
    await requireAdmin();

    const [heartbeats, jobCounts, settings, recentIssues] = await Promise.all([
      prisma.workerHeartbeat.findMany({ orderBy: { lastBeatAt: "desc" }, take: 5 }),
      prisma.messageJob.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.appSettings.findUnique({ where: { id: "default" } }),
      prisma.eventOccurrence.findMany({
        where: { status: "ISSUE" },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { event: { select: { name: true } }, schedule: { select: { name: true } } },
      }),
    ]);

    let dbHealthy = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }

    return apiOk({
      dbHealthy,
      telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
      automationEnabled: settings?.automationEnabled ?? false,
      lastCalendarSyncAt: settings?.lastCalendarSyncAt ?? null,
      lastCalendarSyncStatus: settings?.lastCalendarSyncStatus ?? "PENDING",
      lastCalendarSyncError: settings?.lastCalendarSyncError ?? null,
      heartbeats,
      jobCounts: jobCounts.reduce<Record<string, number>>((acc, item) => {
        acc[item.status] = item._count._all;
        return acc;
      }, {}),
      recentIssues,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
