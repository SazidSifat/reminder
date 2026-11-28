import { NextRequest } from "next/server";
import { AudioCategory, ContentStatus } from "@prisma/client";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiError, apiOk, handleApiError } from "@/lib/api-response";
import { saveUploadedAudioFile } from "@/lib/audio-storage";
import {
  audioAssetInputSchema,
  createAudioAsset,
  listAudioAssets,
} from "@/modules/audio/service";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search") || undefined;
    const category = sp.get("category") as AudioCategory | null;
    const status = sp.get("status") as ContentStatus | null;
    const tag = sp.get("tag") || undefined;

    const items = await listAudioAssets({
      search,
      category: category || undefined,
      status: status || undefined,
      tag,
    });
    return apiOk(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return apiError("Audio file field 'file' is required", 400);
      }

      const arrayBuffer = await file.arrayBuffer();
      const uploaded = await saveUploadedAudioFile({
        buffer: Buffer.from(arrayBuffer),
        originalName: file.name,
        mimeType: file.type,
      });

      const title = String(formData.get("title") || file.name.replace(/\.[^.]+$/, "")).trim();
      const performer = String(formData.get("performer") || "").trim() || null;
      const category = (String(formData.get("category") || "TILAWAT") as AudioCategory);
      const status = (String(formData.get("status") || "APPROVED") as ContentStatus);
      const tagsRaw = String(formData.get("tags") || "");
      const tags = tagsRaw
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const surahRaw = formData.get("surahNumber");
      const surahNumber = surahRaw ? Number(surahRaw) : null;
      const ayatRange = String(formData.get("ayatRange") || "").trim() || null;
      const description = String(formData.get("description") || "").trim() || null;

      const parsed = audioAssetInputSchema.parse({
        title,
        performer,
        category,
        storageProvider: uploaded.storageProvider,
        storageKey: uploaded.storageKey,
        audioUrl: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        tags,
        surahNumber: surahNumber && !Number.isNaN(surahNumber) ? surahNumber : null,
        ayatRange,
        description,
        status,
      });

      const created = await createAudioAsset(parsed);
      return apiCreated(created);
    }

    const body = await req.json();
    const parsed = audioAssetInputSchema.parse(body);
    const created = await createAudioAsset(parsed);
    return apiCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}
