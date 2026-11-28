import { NextRequest } from "next/server";
import { RecurrenceType, TemplateType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";

const patchSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  description: z.string().max(500).optional().nullable(),
  eventId: z.string().optional().nullable(),
  recurrenceType: z.nativeEnum(RecurrenceType).optional(),
  timeOfDay: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z.string().optional(),
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
  topicTags: z.array(z.string()).optional(),
  contentId: z.string().optional().nullable(),
  templateType: z.nativeEnum(TemplateType).optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.parse(body);
    const updated = await prisma.schedule.update({
      where: { id },
      data: {
        ...parsed,
        ...(parsed.topicTags !== undefined
          ? { topicTags: parsed.topicTags.map((t) => t.trim().toLowerCase()).filter(Boolean) }
          : {}),
      },
    });
    return apiOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    await prisma.schedule.delete({ where: { id } });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
