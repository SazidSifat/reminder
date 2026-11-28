import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, handleApiError } from "@/lib/api-response";
import { importQuranAyahAsDraft } from "@/modules/content/service";

const importSchema = z.object({
  surahNumber: z.number().int().min(1).max(114),
  ayahNumber: z.number().int().min(1).max(286),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = importSchema.parse(body);
    const created = await importQuranAyahAsDraft(parsed.surahNumber, parsed.ayahNumber);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
