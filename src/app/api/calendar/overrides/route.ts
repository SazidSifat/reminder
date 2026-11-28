import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import {
  deleteCalendarOverride,
  upsertCalendarOverride,
} from "@/modules/calendar/service";
import { prisma } from "@/lib/prisma";

const overrideSchema = z.object({
  gregorianDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hijriDay: z.number().int().min(1).max(30),
  hijriMonth: z.number().int().min(1).max(12),
  hijriYear: z.number().int().min(1300).max(1600),
  hijriMonthNameEn: z.string().optional(),
  note: z.string().max(500).optional().nullable(),
  isObserved: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireAdmin();
    const overrides = await prisma.calendarOverride.findMany({
      orderBy: { gregorianDate: "desc" },
    });
    return apiOk(overrides);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = overrideSchema.parse(body);
    const saved = await upsertCalendarOverride(parsed);
    return apiOk(saved);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin();
    const gregorianDate = req.nextUrl.searchParams.get("gregorianDate");
    if (!gregorianDate) {
      throw new Error("gregorianDate query parameter is required");
    }
    await deleteCalendarOverride(gregorianDate);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
