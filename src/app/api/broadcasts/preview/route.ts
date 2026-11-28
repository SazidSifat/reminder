import { NextRequest } from "next/server";
import { TemplateType } from "@prisma/client";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { renderBroadcastPreview } from "@/modules/broadcasts/service";
import { prisma } from "@/lib/prisma";

const previewSchema = z.object({
  title: z.string().default("Announcement"),
  messageBody: z.string().default(""),
  contentId: z.string().optional().nullable(),
  templateType: z.nativeEnum(TemplateType).default(TemplateType.BROADCAST),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = previewSchema.parse(body);
    const [preview, estimatedRecipients] = await Promise.all([
      renderBroadcastPreview(parsed),
      prisma.subscriber.count({ where: { isActive: true } }),
    ]);
    return apiOk({ preview, estimatedRecipients });
  } catch (err) {
    return handleApiError(err);
  }
}
