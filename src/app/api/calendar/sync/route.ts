import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { syncGregorianMonth } from "@/modules/calendar/service";
import { nowInTimezone } from "@/lib/timezone";

const syncSchema = z.object({
  year: z.number().int().min(1900).max(2100).optional(),
  month: z.number().int().min(1).max(12).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json().catch(() => ({}));
    const parsed = syncSchema.parse(body);

    const now = nowInTimezone();
    const year = parsed.year ?? now.year;
    const month = parsed.month ?? now.month;

    const result = await syncGregorianMonth(year, month);
    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
