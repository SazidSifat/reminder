import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";

const patchSchema = z.object({
  isActive: z.boolean(),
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

    const existing = await prisma.subscriber.findUnique({ where: { id } });
    if (!existing) throw new Error("NOT_FOUND");

    const updated = await prisma.subscriber.update({
      where: { id },
      data: {
        isActive: parsed.isActive,
        unsubscribedAt: parsed.isActive ? null : new Date(),
        deactivatedByAdmin: !parsed.isActive,
      },
    });
    return apiOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
