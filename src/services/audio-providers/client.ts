import { z } from "zod";
import { logger } from "@/lib/logger";

export const QURAN_AUDIO_RECITERS = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy" },
  { id: "ar.abdulbasitmurattal", name: "Abdul Basit (Murattal)" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary" },
  { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi" },
] as const;

export const VERIFIED_QURANIC_DUAS = [
  {
    id: "dua-2-201",
    title: "Rabbana Atina fid-Dunya Hasanah",
    surahNumber: 2,
    ayahNumber: 201,
    tags: ["dua", "hope", "gratitude"],
    reference: "Surah Al-Baqarah (2:201)",
  },
  {
    id: "dua-2-286",
    title: "Rabbana La Tu'akhidhna (Forgiveness & Mercy)",
    surahNumber: 2,
    ayahNumber: 286,
    tags: ["dua", "forgiveness", "ramadan"],
    reference: "Surah Al-Baqarah (2:286)",
  },
  {
    id: "dua-21-87",
    title: "Dua of Prophet Yunus (Relief in Hardship)",
    surahNumber: 21,
    ayahNumber: 87,
    tags: ["dua", "patience", "tawakkul"],
    reference: "Surah Al-Anbiya (21:87)",
  },
  {
    id: "dua-14-40",
    title: "Rabbi-j'alni Muqim as-Salah",
    surahNumber: 14,
    ayahNumber: 40,
    tags: ["dua", "salah", "family"],
    reference: "Surah Ibrahim (14:40)",
  },
  {
    id: "dua-25-74",
    title: "Rabbana Hab Lana Min Azwajina",
    surahNumber: 25,
    ayahNumber: 74,
    tags: ["dua", "hope", "gratitude"],
    reference: "Surah Al-Furqan (25:74)",
  },
] as const;

export interface ApiAudioResult {
  title: string;
  performer: string;
  audioUrl: string;
  category: "SURAH" | "TILAWAT" | "DUA";
  surahNumber?: number;
  ayatRange?: string;
  reference?: string;
  tags: string[];
  source: "alquran-cloud" | "external-dua-api";
}

function getReciterName(reciterId: string): string {
  return QURAN_AUDIO_RECITERS.find((r) => r.id === reciterId)?.name ?? reciterId;
}

export async function fetchSurahAudioFromApi(
  surahNumber: number,
  reciter = "ar.alafasy",
  fetchImpl: typeof fetch = fetch
): Promise<ApiAudioResult> {
  const url = `https://api.alquran.cloud/v1/surah/${surahNumber}/${reciter}`;
  let title = `Surah ${surahNumber} Recitation`;

  try {
    const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: { englishName?: string; englishNameTranslation?: string };
      };
      if (json.data?.englishName) {
        title = `Surah ${json.data.englishName} (${surahNumber})`;
      }
    }
  } catch (err) {
    logger.warn("AlQuran Cloud Surah metadata fetch failed; using CDN audio URL", {
      surahNumber,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return {
    title,
    performer: getReciterName(reciter),
    audioUrl: `https://cdn.islamic.network/quran/audio-surah/128/${reciter}/${surahNumber}.mp3`,
    category: "SURAH",
    surahNumber,
    reference: `Surah ${surahNumber}`,
    tags: ["quran", "surah", "tilawat"],
    source: "alquran-cloud",
  };
}

export async function fetchAyatAudioFromApi(
  surahNumber: number,
  ayahNumber: number,
  reciter = "ar.alafasy",
  fetchImpl: typeof fetch = fetch
): Promise<ApiAudioResult> {
  const url = `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/${reciter}`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`AlQuran Cloud Ayat audio API returned HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    data?: {
      audio?: string;
      surah?: { englishName?: string };
      numberInSurah?: number;
    };
  };

  if (!json.data?.audio) {
    throw new Error("No audio URL returned from AlQuran Cloud API");
  }

  const surahName = json.data.surah?.englishName ?? `Surah ${surahNumber}`;
  return {
    title: `${surahName} (${surahNumber}:${ayahNumber})`,
    performer: getReciterName(reciter),
    audioUrl: json.data.audio,
    category: "TILAWAT",
    surahNumber,
    ayatRange: String(ayahNumber),
    reference: `${surahName} (${surahNumber}:${ayahNumber})`,
    tags: ["quran", "tilawat"],
    source: "alquran-cloud",
  };
}

const externalDuaResponseSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string(),
        audioUrl: z.string().url(),
        performer: z.string().optional(),
        reference: z.string().optional(),
        tags: z.array(z.string()).optional(),
      })
    )
    .optional(),
});

export async function fetchDuaAudioFromApi(
  options: {
    duaPresetId?: string;
    query?: string;
    reciter?: string;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<ApiAudioResult[]> {
  const reciter = options.reciter || "ar.alafasy";
  const fetchFn = options.fetchImpl ?? fetch;
  const results: ApiAudioResult[] = [];

  // 1. Query configurable external Dua Audio API if configured in env
  const externalUrl = process.env.DUA_AUDIO_API_URL?.trim();
  if (externalUrl) {
    try {
      const url = new URL(externalUrl);
      if (options.query) url.searchParams.set("q", options.query);
      const res = await fetchFn(url.toString(), { headers: { Accept: "application/json" } });
      if (res.ok) {
        const json = await res.json();
        const parsed = externalDuaResponseSchema.safeParse(json);
        for (const item of parsed.success ? parsed.data.items ?? [] : []) {
          results.push({
            title: item.title,
            performer: item.performer || "Dua Audio API",
            audioUrl: item.audioUrl,
            category: "DUA",
            reference: item.reference,
            tags: item.tags?.length ? item.tags : ["dua"],
            source: "external-dua-api",
          });
        }
      }
    } catch (err) {
      logger.warn("External Dua Audio API failed", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 2. Verified Quranic Duas backed by AlQuran Cloud recitation API
  const presets = options.duaPresetId
    ? VERIFIED_QURANIC_DUAS.filter((d) => d.id === options.duaPresetId)
    : options.query
      ? VERIFIED_QURANIC_DUAS.filter((d) =>
          `${d.title} ${d.tags.join(" ")} ${d.reference}`
            .toLowerCase()
            .includes(options.query!.toLowerCase())
        )
      : VERIFIED_QURANIC_DUAS.slice(0, 3);

  const selectedPresets = presets.length > 0 ? presets : [VERIFIED_QURANIC_DUAS[0]];
  for (const preset of selectedPresets) {
    try {
      const ayatAudio = await fetchAyatAudioFromApi(
        preset.surahNumber,
        preset.ayahNumber,
        reciter,
        fetchFn
      );
      results.push({
        ...ayatAudio,
        title: preset.title,
        category: "DUA",
        reference: preset.reference,
        tags: [...preset.tags],
      });
    } catch {
      // ignore unreachable individual preset
    }
  }

  return results;
}
