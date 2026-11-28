import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { getMonthCalendarDays } from "@/modules/calendar/service";
import { getEventsMatchingDay } from "@/modules/events/service";
import { prisma } from "@/lib/prisma";
import { nowInTimezone } from "@/lib/timezone";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    const timezone = settings?.timezone || process.env.APP_TIMEZONE || "Asia/Dhaka";
    const now = nowInTimezone(timezone);

    const year = Number(req.nextUrl.searchParams.get("year")) || now.year;
    const month = Number(req.nextUrl.searchParams.get("month")) || now.month;

    const days = await getMonthCalendarDays(year, month);

    const daysWithEvents = await Promise.all(
      days.map(async (day) => {
        const events = await getEventsMatchingDay(day, timezone, true);
        return {
          ...day,
          events: events.map((ev) => ({
            id: ev.id,
            slug: ev.slug,
            name: ev.name,
            eventType: ev.eventType,
            enabled: ev.enabled,
            deliveryTime: ev.deliveryTime,
            description: ev.description,
          })),
        };
      })
    );

    return apiOk({
      year,
      month,
      timezone,
      lastCalendarSyncAt: settings?.lastCalendarSyncAt ?? null,
      lastCalendarSyncStatus: settings?.lastCalendarSyncStatus ?? null,
      lastCalendarSyncError: settings?.lastCalendarSyncError ?? null,
      days: daysWithEvents,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
