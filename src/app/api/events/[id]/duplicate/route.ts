import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, handleApiError } from "@/lib/api-response";
import { duplicateEvent } from "@/modules/events/service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const copy = await duplicateEvent(id);
    return apiCreated(copy);
  } catch (err) {
    return handleApiError(err);
  }
}
