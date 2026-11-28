import { NextRequest } from "next/server";
import { DeliveryStatus, EventType, JobStatus, OccurrenceStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import {
  addDaysToGregorian,
  formatGregorianDate,
  formatReadableGregorian,
  getStartOfDayUtc,
  nowInTimezone,
} from "@/lib/timezone";
import { resolveCalendarDay } from "@/modules/calendar/service";
import { getEventsMatchingDay } from "@/modules/events/service";
import { getEnv, isTelegramLiveEnabled } from "@/lib/env";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const rangeParam = req.nextUrl.searchParams.get("range");
    const days = rangeParam === "30d" ? 30 : 7;

    const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    const timezone = settings?.timezone || process.env.APP_TIMEZONE || "Asia/Dhaka";
    const localNow = nowInTimezone(timezone);
    const todayGregorian = formatGregorianDate(localNow);
    const todayStartUtc = getStartOfDayUtc(todayGregorian, timezone);
    const chartStartDate = addDaysToGregorian(todayGregorian, -(days - 1));
    const chartStartUtc = getStartOfDayUtc(chartStartDate, timezone);

    const [
      totalSubscribers,
      activeSubscribers,
      inactiveSubscribers,
      deliveredToday,
      totalDelivered,
      pendingJobs,
      failedDeliveries,
      recentDeliveries,
      recentIssues,
      latestHeartbeat,
      todayCalendar,
      chartLogs,
    ] = await Promise.all([
      prisma.subscriber.count(),
      prisma.subscriber.count({ where: { isActive: true } }),
      prisma.subscriber.count({ where: { isActive: false } }),
      prisma.deliveryLog.count({
        where: { status: DeliveryStatus.SENT, deliveredAt: { gte: todayStartUtc } },
      }),
      prisma.deliveryLog.count({ where: { status: DeliveryStatus.SENT } }),
      prisma.messageJob.count({ where: { status: JobStatus.PENDING } }),
      prisma.deliveryLog.count({ where: { status: DeliveryStatus.FAILED } }),
      prisma.deliveryLog.findMany({
        take: 10,
        orderBy: { deliveredAt: "desc" },
        include: {
          subscriber: { select: { username: true, firstName: true, telegramChatId: true } },
          occurrence: { include: { event: { select: { name: true } } } },
          broadcast: { select: { title: true } },
        },
      }),
      prisma.eventOccurrence.findMany({
        where: { status: OccurrenceStatus.ISSUE },
        take: 5,
        orderBy: { createdAt: "desc" },
        include: { event: { select: { name: true } }, schedule: { select: { name: true } } },
      }),
      prisma.workerHeartbeat.findFirst({ orderBy: { lastBeatAt: "desc" } }),
      resolveCalendarDay(todayGregorian),
      prisma.deliveryLog.findMany({
        where: { deliveredAt: { gte: chartStartUtc } },
        select: { status: true, deliveredAt: true },
      }),
    ]);

    // Build upcoming Islamic and Custom events for the next 14 days
    const upcomingIslamic: Array<{ date: string; hijriDate: string; name: string; slug: string }> = [];
    const upcomingCustom: Array<{ date: string; hijriDate: string; name: string; slug: string }> = [];

    for (let i = 0; i < 14; i++) {
      const gDate = addDaysToGregorian(todayGregorian, i);
      const dayInfo = i === 0 ? todayCalendar : await resolveCalendarDay(gDate);
      const matched = await getEventsMatchingDay(dayInfo, timezone);
      for (const ev of matched) {
        const entry = {
          date: gDate,
          hijriDate: `${dayInfo.hijriDay} ${dayInfo.hijriMonthNameEn} ${dayInfo.hijriYear}`,
          name: ev.name,
          slug: ev.slug,
        };
        if (ev.eventType === EventType.BUILTIN_ISLAMIC) {
          if (upcomingIslamic.length < 6) upcomingIslamic.push(entry);
        } else {
          if (upcomingCustom.length < 6) upcomingCustom.push(entry);
        }
      }
    }

    // Group chart logs by date in configured timezone
    const dailyMap = new Map<string, { date: string; sent: number; failed: number }>();
    for (let i = 0; i < days; i++) {
      const d = addDaysToGregorian(chartStartDate, i);
      dailyMap.set(d, { date: d, sent: 0, failed: 0 });
    }
    for (const log of chartLogs) {
      const dStr = formatGregorianDate(nowInTimezone(timezone, log.deliveredAt));
      const bucket = dailyMap.get(dStr);
      if (bucket) {
        if (log.status === DeliveryStatus.SENT) bucket.sent += 1;
        else if (log.status === DeliveryStatus.FAILED) bucket.failed += 1;
      }
    }

    const workerAlive =
      latestHeartbeat !== null &&
      Date.now() - latestHeartbeat.lastBeatAt.getTime() < 5 * 60 * 1000;

    const env = getEnv();

    return apiOk({
      stats: {
        totalSubscribers,
        activeSubscribers,
        inactiveSubscribers,
        deliveredToday,
        totalDelivered,
        pendingJobs,
        failedDeliveries,
      },
      dates: {
        timezone,
        gregorianDate: todayGregorian,
        gregorianReadable: formatReadableGregorian(todayGregorian, timezone),
        hijriDate: `${todayCalendar.hijriDay} ${todayCalendar.hijriMonthNameEn} ${todayCalendar.hijriYear} AH`,
        hijriMonthNameAr: todayCalendar.hijriMonthNameAr,
        isCalculatedHijri: todayCalendar.isCalculated,
        isObservedOverride: todayCalendar.isObserved,
      },
      upcomingIslamic,
      upcomingCustom,
      recentDeliveries,
      issues: recentIssues,
      systemStatus: {
        telegramMode: isTelegramLiveEnabled() ? "live" : "mock",
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        telegramConnected: latestHeartbeat?.telegramConnected ?? (env.TELEGRAM_MODE === "mock"),
        calendarLastSyncAt: settings?.lastCalendarSyncAt ?? null,
        calendarSyncStatus: settings?.lastCalendarSyncStatus ?? "PENDING",
        workerAlive,
        workerLastBeatAt: latestHeartbeat?.lastBeatAt ?? null,
        automationEnabled: settings?.automationEnabled ?? false,
      },
      chart: Array.from(dailyMap.values()),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
