import { NextRequest } from "next/server";
import { CalendarType, EventType } from "@prisma/client";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";
import { createEvent, eventInputSchema, listEvents } from "@/modules/events/service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search") || undefined;
    const eventType = sp.get("eventType") as EventType | null;
    const calendarType = sp.get("calendarType") as CalendarType | null;
    const enabledParam = sp.get("enabled");
    const page = Number(sp.get("page")) || 1;
    const pageSize = Number(sp.get("pageSize")) || 20;

    const result = await listEvents({
      search,
      eventType: eventType || undefined,
      calendarType: calendarType || undefined,
      enabled: enabledParam === "true" ? true : enabledParam === "false" ? false : undefined,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = eventInputSchema.parse(body);
    const created = await createEvent(parsed);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
