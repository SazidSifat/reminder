import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";
import { createTag, listTags } from "@/modules/content/service";

const tagSchema = z.object({
  name: z.string().min(1).max(60),
  description: z.string().max(240).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const tags = await listTags();
    return apiOk(tags);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = tagSchema.parse(body);
    const created = await createTag(parsed.name, parsed.description);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
