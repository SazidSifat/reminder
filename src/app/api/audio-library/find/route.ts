import { NextRequest } from "next/server";
import { AudioCategory, ContentStatus } from "@prisma/client";
import { z } from "zod";
import { requireAdmin } from "@/modules/auth/require-admin";
import { apiCreated, apiOk, handleApiError } from "@/lib/api-response";
import { findAudioForContext, resolveDailyPerspective } from "@/modules/perspective/service";
import { resolveCalendarDay } from "@/modules/calendar/service";
import { formatGregorianDate, nowInTimezone } from "@/lib/timezone";
import { prisma } from "@/lib/prisma";
import { createAudioAsset } from "@/modules/audio/service";
import { saveUploadedAudioFile } from "@/lib/audio-storage";
import {
  fetchAyatAudioFromApi,
  fetchDuaAudioFromApi,
  fetchSurahAudioFromApi,
} from "@/services/audio-providers/client";

const findAudioSchema = z.object({
  action: z
    .enum(["find", "import_quran_audio", "fetch_dua_audio", "save_api_audio"])
    .default("find"),
  query: z.string().max(300).optional(),
  tags: z.array(z.string()).default([]),
  surahNumber: z.number().int().min(1).max(114).optional().nullable(),
  ayahNumber: z.number().int().min(1).max(286).optional().nullable(),
  reciter: z.string().max(60).optional(),
  duaPresetId: z.string().optional(),
  useAi: z.boolean().optional(),
  saveToLibrary: z.boolean().default(false),
  apiItem: z
    .object({
      title: z.string().min(2).max(200),
      performer: z.string().optional().nullable(),
      audioUrl: z.string().url(),
      category: z.nativeEnum(AudioCategory).default(AudioCategory.TILAWAT),
      surahNumber: z.number().int().min(1).max(114).optional().nullable(),
      ayatRange: z.string().optional().nullable(),
      reference: z.string().optional().nullable(),
      tags: z.array(z.string()).default([]),
    })
    .optional(),
});

async function downloadAndSaveApiAudio(item: {
  title: string;
  performer?: string | null;
  audioUrl: string;
  category: AudioCategory;
  surahNumber?: number | null;
  ayatRange?: string | null;
  reference?: string | null;
  tags: string[];
}) {
  const audioRes = await fetch(item.audioUrl);
  if (!audioRes.ok) {
    throw new Error(`Failed to fetch audio file (${audioRes.status})`);
  }
  const buffer = Buffer.from(await audioRes.arrayBuffer());
  const uploaded = await saveUploadedAudioFile({
    buffer,
    originalName: `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp3`,
    mimeType: "audio/mpeg",
  });

  return createAudioAsset({
    title: item.title,
    performer: item.performer ?? null,
    category: item.category,
    storageProvider: uploaded.storageProvider,
    storageKey: uploaded.storageKey,
    audioUrl: uploaded.url,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.sizeBytes,
    tags: item.tags.length ? item.tags : ["quran", "tilawat"],
    surahNumber: item.surahNumber ?? null,
    ayatRange: item.ayatRange ?? null,
    description: item.reference ?? null,
    status: ContentStatus.APPROVED,
  });
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = findAudioSchema.parse(body);

    if (parsed.action === "save_api_audio" && parsed.apiItem) {
      const created = await downloadAndSaveApiAudio({
        ...parsed.apiItem,
        tags: parsed.tags.length ? parsed.tags : parsed.apiItem.tags,
      });
      return apiCreated(created);
    }

    if (parsed.action === "import_quran_audio") {
      const surah = parsed.surahNumber ?? 1;
      const ayah = parsed.ayahNumber;
      const reciter = parsed.reciter || "ar.alafasy";

      const apiResult = ayah
        ? await fetchAyatAudioFromApi(surah, ayah, reciter)
        : await fetchSurahAudioFromApi(surah, reciter);

      if (!parsed.saveToLibrary) {
        return apiOk(apiResult);
      }

      const created = await downloadAndSaveApiAudio({
        title: apiResult.title,
        performer: apiResult.performer,
        audioUrl: apiResult.audioUrl,
        category: apiResult.category === "SURAH" ? AudioCategory.SURAH : AudioCategory.TILAWAT,
        surahNumber: apiResult.surahNumber,
        ayatRange: apiResult.ayatRange,
        reference: apiResult.reference,
        tags: parsed.tags.length ? parsed.tags : apiResult.tags,
      });
      return apiCreated(created);
    }

    if (parsed.action === "fetch_dua_audio") {
      const items = await fetchDuaAudioFromApi({
        duaPresetId: parsed.duaPresetId,
        query: parsed.query,
        reciter: parsed.reciter,
      });

      if (parsed.saveToLibrary && items[0]) {
        const first = items[0];
        const created = await downloadAndSaveApiAudio({
          title: first.title,
          performer: first.performer,
          audioUrl: first.audioUrl,
          category: AudioCategory.DUA,
          surahNumber: first.surahNumber,
          ayatRange: first.ayatRange,
          reference: first.reference,
          tags: parsed.tags.length ? parsed.tags : first.tags,
        });
        return apiCreated(created);
      }

      return apiOk({ items });
    }

    const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    const tz = settings?.timezone || "Asia/Dhaka";
    const today = formatGregorianDate(nowInTimezone(tz));
    const day = await resolveCalendarDay(today);
    const perspective = resolveDailyPerspective(day, [], settings?.defaultLanguage ?? "both");

    const combinedTags = Array.from(
      new Set([...parsed.tags.map((t) => t.toLowerCase()), ...perspective.recommendedTags])
    );

    const result = await findAudioForContext({
      query: parsed.query,
      tags: combinedTags,
      surahNumber: parsed.surahNumber,
      dayPhilosophy: perspective.philosophy,
      avoidanceDays: settings?.duplicateAvoidanceDays ?? 14,
      useAi: parsed.useAi ?? Boolean(settings?.aiRecommendationEnabled),
    });

    return apiOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
