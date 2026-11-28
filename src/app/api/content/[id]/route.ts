import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import { contentInputSchema, deleteContent, updateContent } from "@/modules/content/service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = contentInputSchema.partial().parse(body);
    const updated = await updateContent(id, parsed);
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
    await deleteContent(id);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
