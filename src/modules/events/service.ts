import {
  CalendarType,
  ContentSelectionMode,
  EventType,
  Prisma,
  RecurrenceType,
  TemplateType,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ResolvedCalendarDay, resolveCalendarDay } from "@/modules/calendar/service";
import { doesEventMatchDay } from "./recurrence";

export const eventInputSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(1000).optional().nullable(),
  eventType: z.nativeEnum(EventType).default(EventType.CUSTOM),
  calendarType: z.nativeEnum(CalendarType).default(CalendarType.GREGORIAN),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
    .optional()
    .nullable(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
    .optional()
    .nullable(),
  hijriMonth: z.number().int().min(1).max(12).optional().nullable(),
  hijriDay: z.number().int().min(1).max(30).optional().nullable(),
  hijriEndMonth: z.number().int().min(1).max(12).optional().nullable(),
  hijriEndDay: z.number().int().min(1).max(30).optional().nullable(),
  observedDayOffset: z.number().int().min(-5).max(5).default(0),
  recurrenceType: z.nativeEnum(RecurrenceType).default(RecurrenceType.ONE_TIME_GREGORIAN),
  recurrenceDayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  offsetDays: z.number().int().min(-30).max(30).default(0),
  topicTags: z.array(z.string().min(1)).default([]),
  priority: z.number().int().min(1).max(100).default(50),
  deliveryTime: z.string().regex(/^\d{2}:\d{2}$/, "Expected HH:mm").default("06:00"),
  contentSelectionMode: z.nativeEnum(ContentSelectionMode).default(ContentSelectionMode.TOPIC_MATCH),
  templateType: z.nativeEnum(TemplateType).default(TemplateType.CUSTOM_EVENT),
  enabled: z.boolean().default(true),
  assignedContentIds: z.array(z.string()).default([]),
});

export type EventInput = z.infer<typeof eventInputSchema>;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function ensureUniqueSlug(baseName: string): Promise<string> {
  const base = slugify(baseName) || "event";
  const existing = await prisma.event.findUnique({ where: { slug: base } });
  if (!existing) return base;
  return `${base}-${Date.now().toString(36)}`;
}

export async function listEvents(params: {
  search?: string;
  eventType?: EventType;
  calendarType?: CalendarType;
  enabled?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));

  const where: Prisma.EventWhereInput = {
    ...(params.eventType ? { eventType: params.eventType } : {}),
    ...(params.calendarType ? { calendarType: params.calendarType } : {}),
    ...(typeof params.enabled === "boolean" ? { enabled: params.enabled } : {}),
    ...(params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: "insensitive" } },
            { description: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      include: {
        assignedContents: {
          orderBy: { sortOrder: "asc" },
          include: { content: { select: { id: true, title: true, status: true, contentType: true } } },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.event.count({ where }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function createEvent(input: EventInput) {
  const slug = await ensureUniqueSlug(input.name);
  const { assignedContentIds, ...data } = input;

  return prisma.event.create({
    data: {
      ...data,
      slug,
      topicTags: data.topicTags.map((t) => t.trim().toLowerCase()).filter(Boolean),
      assignedContents: assignedContentIds.length
        ? {
            create: assignedContentIds.map((contentId, idx) => ({
              contentId,
              sortOrder: idx,
            })),
          }
        : undefined,
    },
    include: {
      assignedContents: {
        include: { content: { select: { id: true, title: true, status: true } } },
      },
    },
  });
}

export async function updateEvent(id: string, input: Partial<EventInput>) {
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");

  const { assignedContentIds, ...data } = input;

  return prisma.$transaction(async (tx) => {
    if (assignedContentIds !== undefined) {
      await tx.eventContent.deleteMany({ where: { eventId: id } });
      if (assignedContentIds.length > 0) {
        await tx.eventContent.createMany({
          data: assignedContentIds.map((contentId, idx) => ({
            eventId: id,
            contentId,
            sortOrder: idx,
          })),
        });
      }
    }

    return tx.event.update({
      where: { id },
      data: {
        ...data,
        ...(data.topicTags !== undefined
          ? { topicTags: data.topicTags.map((t) => t.trim().toLowerCase()).filter(Boolean) }
          : {}),
      },
      include: {
        assignedContents: {
          orderBy: { sortOrder: "asc" },
          include: { content: { select: { id: true, title: true, status: true } } },
        },
      },
    });
  });
}

export async function deleteEvent(id: string) {
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");
  if (existing.isBuiltin) {
    throw new Error("Built-in events cannot be deleted; disable them instead.");
  }
  return prisma.event.delete({ where: { id } });
}

export async function duplicateEvent(id: string) {
  const existing = await prisma.event.findUnique({
    where: { id },
    include: { assignedContents: true },
  });
  if (!existing) throw new Error("NOT_FOUND");

  const newName = `${existing.name} (Copy)`;
  const slug = await ensureUniqueSlug(newName);

  return prisma.event.create({
    data: {
      slug,
      name: newName,
      description: existing.description,
      eventType: EventType.CUSTOM,
      calendarType: existing.calendarType,
      startDate: existing.startDate,
      endDate: existing.endDate,
      hijriMonth: existing.hijriMonth,
      hijriDay: existing.hijriDay,
      hijriEndMonth: existing.hijriEndMonth,
      hijriEndDay: existing.hijriEndDay,
      observedDayOffset: existing.observedDayOffset,
      recurrenceType: existing.recurrenceType,
      recurrenceDayOfWeek: existing.recurrenceDayOfWeek,
      offsetDays: existing.offsetDays,
      topicTags: existing.topicTags,
      priority: existing.priority,
      deliveryTime: existing.deliveryTime,
      contentSelectionMode: existing.contentSelectionMode,
      templateType: TemplateType.CUSTOM_EVENT,
      isBuiltin: false,
      enabled: false,
      assignedContents: existing.assignedContents.length
        ? {
            create: existing.assignedContents.map((ac) => ({
              contentId: ac.contentId,
              sortOrder: ac.sortOrder,
            })),
          }
        : undefined,
    },
  });
}

export async function getEventsMatchingDay(
  day: ResolvedCalendarDay,
  timezone: string,
  includeDisabled = false
) {
  const events = await prisma.event.findMany({
    where: includeDisabled ? {} : { enabled: true },
    include: {
      assignedContents: {
        orderBy: { sortOrder: "asc" },
        include: { content: { include: { tags: { include: { tag: true } } } } },
      },
    },
    orderBy: [{ priority: "desc" }, { name: "asc" }],
  });

  const matching = [];
  for (const ev of events) {
    const matches = await doesEventMatchDay(
      ev,
      day,
      (gDate) => resolveCalendarDay(gDate),
      timezone
    );
    if (matches) {
      matching.push(ev);
    }
  }
  return matching;
}
