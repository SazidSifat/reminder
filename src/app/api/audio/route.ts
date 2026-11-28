import { NextRequest } from "next/server";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiError, handleApiError } from "@/lib/api-response";
import { saveUploadedAudioFile } from "@/lib/audio-storage";

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return apiError("Audio file field 'file' is required", 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const saved = await saveUploadedAudioFile({
      buffer: Buffer.from(arrayBuffer),
      originalName: file.name,
      mimeType: file.type,
    });

    return apiCreated({
      ...saved,
      originalName: file.name,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
