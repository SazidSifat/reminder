import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiOk, handleApiError } from "@/lib/api-response";
import {
  audioAssetInputSchema,
  deleteAudioAsset,
  updateAudioAsset,
} from "@/modules/audio/service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = audioAssetInputSchema.partial().parse(body);
    const updated = await updateAudioAsset(id, parsed);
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
    await deleteAudioAsset(id);
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
