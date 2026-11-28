import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { generateBroadcastMessageFromAudio } from "@/modules/broadcasts/service";

const generateSchema = z.object({
  audioUrl: z.string().optional().nullable(),
  audioTitle: z.string().optional().nullable(),
  audioPerformer: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),
  useAi: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = generateSchema.parse(body);
    const result = await generateBroadcastMessageFromAudio(parsed);
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
