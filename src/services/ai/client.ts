import { z } from "zod";
import { getActiveAiProvider, isAiConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";

const aiResponseSchema = z.object({
  dayPhilosophy: z.string().min(5).max(600),
  wishesMessage: z.string().min(5).max(1000),
  selectedAyatId: z.string().nullable().optional(),
  selectedSurahId: z.string().nullable().optional(),
  selectedAudioId: z.string().nullable().optional(),
  rationale: z.string().max(400).optional(),
});

export type AiRecommendationOutput = z.infer<typeof aiResponseSchema>;

export interface AiCandidateItem {
  id: string;
  title: string;
  type: string;
  tags: string[];
  reference?: string | null;
  surahNumber?: number | null;
  description?: string | null;
}

const aiAudioFindSchema = z.object({
  selectedAudioId: z.string().nullable(),
  recommendedSurahNumber: z.number().int().min(1).max(114).nullable().optional(),
  reason: z.string().max(400),
});

export type AiAudioFindOutput = z.infer<typeof aiAudioFindSchema>;

async function callStructuredJsonAi(params: {
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  fetchImpl?: typeof fetch;
}): Promise<unknown | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.AI_API_KEY?.trim();
  const explicitProvider = process.env.AI_PROVIDER?.trim();
  const isGeminiKey = Boolean(
    geminiKey ||
      explicitProvider === "gemini" ||
      (openaiKey && (openaiKey.startsWith("AIza") || openaiKey.startsWith("AQ.")))
  );
  const useGemini = explicitProvider === "openai" ? false : isGeminiKey;
  const effectiveGeminiKey = geminiKey || (useGemini ? openaiKey || "" : "");

  if (!effectiveGeminiKey && !openaiKey && !params.fetchImpl) {
    return null;
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (useGemini) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const res = await fetchFn(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": effectiveGeminiKey || "test-gemini-key",
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: params.temperature,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`Gemini API returned HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;
      return JSON.parse(rawText);
    }

    const baseUrl = (process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(
      /\/+$/,
      ""
    );
    const model = process.env.AI_MODEL?.trim() || "gpt-4o-mini";

    const res = await fetchFn(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey || "test-key"}`,
      },
      body: JSON.stringify({
        model,
        temperature: params.temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`AI API returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = json.choices?.[0]?.message?.content;
    if (!rawContent) return null;
    return JSON.parse(rawContent);
  } catch (err) {
    const active = getActiveAiProvider();
    logger.warn("AI API unavailable; falling back to deterministic engine", {
      provider: active.provider,
      configured: isAiConfigured(),
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function findBestAudioWithAi(input: {
  query?: string;
  dayPhilosophy?: string;
  eventName?: string;
  surahNumber?: number | null;
  tags: string[];
  audioCandidates: AiCandidateItem[];
  fetchImpl?: typeof fetch;
}): Promise<AiAudioFindOutput | null> {
  const systemPrompt = [
    "You are an Islamic audio curator for Daily Noor.",
    "Given the day's philosophy, search query, topic tags, or Surah context, pick the SINGLE best matching audio ID from audioCandidates (or null if none fit).",
    "Optionally suggest a relevant Quran Surah number (1-114) if helpful for recitation.",
    "STRICT RULE: Never invent fake IDs or fabricate religious texts.",
    "Respond in strict JSON with keys: selectedAudioId, recommendedSurahNumber, reason.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    query: input.query ?? null,
    dayPhilosophy: input.dayPhilosophy ?? null,
    eventName: input.eventName ?? null,
    surahNumber: input.surahNumber ?? null,
    tags: input.tags,
    audioCandidates: input.audioCandidates.slice(0, 25),
  });

  const parsedJson = await callStructuredJsonAi({
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    fetchImpl: input.fetchImpl,
  });
  if (!parsedJson) return null;

  const parsed = aiAudioFindSchema.safeParse(parsedJson);
  return parsed.success ? parsed.data : null;
}

export async function generatePerspectiveWithAi(input: {
  gregorianDate: string;
  hijriDateLabel: string;
  weekday: string;
  language: string;
  dayTheme: string;
  events: string[];
  ayatCandidates: AiCandidateItem[];
  surahCandidates: AiCandidateItem[];
  audioCandidates: AiCandidateItem[];
  fetchImpl?: typeof fetch;
}): Promise<AiRecommendationOutput | null> {
  const systemPrompt = [
    "You are an Islamic editorial assistant for Daily Noor.",
    "STRICT RULE: NEVER fabricate or quote new Quranic verses, translations, or hadith texts.",
    "You must ONLY select IDs from the provided verified candidate lists (ayatCandidates, surahCandidates, audioCandidates), or null if none fit.",
    "Write a concise, warm, respectful dayPhilosophy and wishesMessage aligned with the Hijri/Gregorian calendar day.",
    "Respond in strict JSON matching keys: dayPhilosophy, wishesMessage, selectedAyatId, selectedSurahId, selectedAudioId, rationale.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    date: input.gregorianDate,
    hijriDate: input.hijriDateLabel,
    weekday: input.weekday,
    preferredLanguage: input.language,
    calendarTheme: input.dayTheme,
    activeEvents: input.events,
    ayatCandidates: input.ayatCandidates.slice(0, 15),
    surahCandidates: input.surahCandidates.slice(0, 15),
    audioCandidates: input.audioCandidates.slice(0, 15),
  });

  const parsedJson = await callStructuredJsonAi({
    systemPrompt,
    userPrompt,
    temperature: 0.4,
    fetchImpl: input.fetchImpl,
  });
  if (!parsedJson) return null;

  const validated = aiResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    logger.warn("AI API response failed schema validation", {
      issues: validated.error.issues,
    });
    return null;
  }

  return validated.data;
}

const aiBroadcastCopySchema = z.object({
  title: z.string().min(2).max(160),
  messageBody: z.string().min(5).max(2000),
  selectedContentId: z.string().nullable().optional(),
});

export type AiBroadcastCopyOutput = z.infer<typeof aiBroadcastCopySchema>;

export async function generateBroadcastCopyForAudioWithAi(input: {
  audioTitle: string;
  audioPerformer?: string | null;
  category?: string | null;
  tags: string[];
  hijriDateLabel: string;
  weekday: string;
  dayPhilosophy: string;
  language: string;
  contentCandidates: AiCandidateItem[];
  fetchImpl?: typeof fetch;
}): Promise<AiBroadcastCopyOutput | null> {
  const systemPrompt = [
    "You are an Islamic editorial assistant for Daily Noor.",
    "STRICT RULE: NEVER fabricate or quote new Quranic verses, translations, or hadith texts.",
    "Write a concise, warm broadcast title and messageBody inviting subscribers to listen to the attached audio in light of its tags and today's calendar perspective.",
    "You may optionally pick ONE matching selectedContentId from contentCandidates (or null).",
    "Respond in strict JSON with keys: title, messageBody, selectedContentId.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    audioTitle: input.audioTitle,
    audioPerformer: input.audioPerformer ?? null,
    category: input.category ?? null,
    audioTags: input.tags,
    hijriDate: input.hijriDateLabel,
    weekday: input.weekday,
    dayPhilosophy: input.dayPhilosophy,
    preferredLanguage: input.language,
    contentCandidates: input.contentCandidates.slice(0, 15),
  });

  const parsedJson = await callStructuredJsonAi({
    systemPrompt,
    userPrompt,
    temperature: 0.4,
    fetchImpl: input.fetchImpl,
  });
  if (!parsedJson) return null;

  const parsed = aiBroadcastCopySchema.safeParse(parsedJson);
  return parsed.success ? parsed.data : null;
}
