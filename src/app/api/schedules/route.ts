import { NextRequest } from "next/server";
import { RecurrenceType, TemplateType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";

const scheduleSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(500).optional().nullable(),
  eventId: z.string().optional().nullable(),
  recurrenceType: z.nativeEnum(RecurrenceType).default(RecurrenceType.DAILY),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).default("06:30"),
  timezone: z.string().default("Asia/Dhaka"),
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
  topicTags: z.array(z.string()).default([]),
  contentId: z.string().optional().nullable(),
  templateType: z.nativeEnum(TemplateType).default(TemplateType.DAILY_REMINDER),
  enabled: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireAdmin();
    const items = await prisma.schedule.findMany({
      include: {
        event: { select: { id: true, name: true } },
        content: { select: { id: true, title: true, status: true } },
      },
      orderBy: [{ enabled: "desc" }, { timeOfDay: "asc" }],
    });
    return apiOk(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = scheduleSchema.parse(body);
    const created = await prisma.schedule.create({
      data: {
        ...parsed,
        topicTags: parsed.topicTags.map((t) => t.trim().toLowerCase()).filter(Boolean),
        eventId: parsed.eventId || null,
        contentId: parsed.contentId || null,
      },
      include: {
        event: { select: { id: true, name: true } },
        content: { select: { id: true, title: true, status: true } },
      },
    });
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
