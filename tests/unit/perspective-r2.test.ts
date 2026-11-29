import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AudioCategory, AudioStorageProvider, ContentStatus } from "@prisma/client";
import { PutObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/prisma";
import { resolveAudioForTelegram, saveUploadedAudioFile } from "@/lib/audio-storage";
import { recommendDailyPackage, resolveDailyPerspective, findAudioForContext } from "@/modules/perspective/service";
import { generateBroadcastMessageFromAudio } from "@/modules/broadcasts/service";
import { buildSurahListKeyboard, listSavedSurahAudioPage } from "@/services/telegram/client";
import { ResolvedCalendarDay } from "@/modules/calendar/service";

function makeDay(overrides: Partial<ResolvedCalendarDay> = {}): ResolvedCalendarDay {
  return {
    gregorianDate: "2026-11-27",
    gregorianDay: 27,
    gregorianMonth: 11,
    gregorianYear: 2026,
    weekday: "Friday",
    hijriDate: "16-06-1448",
    hijriDay: 16,
    hijriMonth: 6,
    hijriMonthNameEn: "Jumada al-Akhirah",
    hijriMonthNameAr: "جُمَادَى الآخِرَة",
    hijriYear: 1448,
    hijriDaysInMonth: 30,
    isCalculated: true,
    isOverridden: false,
    isObserved: false,
    overrideNote: null,
    ...overrides,
  };
}

describe("Cloudflare R2 storage, everyday perspective & AI recommendation", () => {
  const createdAudioIds: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (createdAudioIds.length > 0) {
      await prisma.audioAsset.deleteMany({ where: { id: { in: createdAudioIds } } });
    }
    await prisma.$disconnect();
  });

  it("uploads to Cloudflare R2 via S3Client and resolves R2 buffer for Telegram", async () => {
    const sendMock = vi.fn(async (cmd: unknown) => {
      if (cmd instanceof PutObjectCommand) {
        return { ETag: '"mock-etag"' };
      }
      if (cmd instanceof GetObjectCommand) {
        return {
          ContentType: "audio/mpeg",
          Body: {
            transformToByteArray: async () => Uint8Array.from(Buffer.from("r2-audio-bytes")),
          },
        };
      }
      return {};
    });
    const fakeS3 = { send: sendMock } as unknown as S3Client;

    const uploaded = await saveUploadedAudioFile({
      buffer: Buffer.from("r2-audio-bytes"),
      originalName: "jumuah-kahf.mp3",
      mimeType: "audio/mpeg",
      s3ClientOverride: fakeS3,
    });

    expect(uploaded.storageProvider).toBe("R2");
    expect(uploaded.storageKey).toMatch(/^audio\/.+\.mp3$/);
    expect(uploaded.url).toMatch(/^\/api\/audio\/r2--.+\.mp3$/);

    const resolved = await resolveAudioForTelegram(uploaded.url, fakeS3);
    expect(resolved?.type).toBe("buffer");
    if (resolved?.type === "buffer") {
      expect(resolved.buffer.toString()).toBe("r2-audio-bytes");
    }
  });

  it("resolves Friday Jumu'ah and Ramadan calendar perspectives with relevant tags", () => {
    const fridayPerspective = resolveDailyPerspective(makeDay({ weekday: "Friday" }), [], "both");
    expect(fridayPerspective.recommendedTags).toContain("jumuah");
    expect(fridayPerspective.wishesMessage).toContain("Jumu'ah Mubarak");

    const ramadanPerspective = resolveDailyPerspective(
      makeDay({ hijriMonth: 9, hijriDay: 25, weekday: "Monday" }),
      [],
      "en"
    );
    expect(ramadanPerspective.recommendedTags).toContain("ramadan");
    expect(ramadanPerspective.theme).toContain("Last Ten Nights");
  });

  it("matches tagged AudioAsset with daily perspective and supports optional AI selection + wishes", async () => {
    const taggedAudio = await prisma.audioAsset.create({
      data: {
        title: "Surah Al-Kahf Opening",
        performer: "Reciter Test",
        category: AudioCategory.SURAH,
        storageProvider: AudioStorageProvider.R2,
        storageKey: `audio/test-${Date.now()}.mp3`,
        audioUrl: `/api/audio/r2--test-${Date.now()}.mp3`,
        mimeType: "audio/mpeg",
        sizeBytes: 1024,
        tags: ["jumuah", "hope", "salah"],
        status: ContentStatus.APPROVED,
      },
    });
    createdAudioIds.push(taggedAudio.id);

    // Deterministic tag matching on a Friday
    const detPkg = await recommendDailyPackage({
      gregorianDate: "2026-11-27", // Friday
      useAi: false,
    });
    expect(detPkg.usedAi).toBe(false);
    expect(detPkg.recommendedAudio?.id).toBe(taggedAudio.id);
    expect(detPkg.recommendedAyat).not.toBeNull();

    // AI-assisted ranking + wishes generation with mocked OpenAI-compatible response
    const mockAiFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  dayPhilosophy: "Friday invites serenity, gratitude, and remembrance.",
                  wishesMessage: "Jumu'ah Mubarak! May peace and light fill your Friday.",
                  selectedAyatId: detPkg.recommendedAyat?.id ?? null,
                  selectedSurahId: null,
                  selectedAudioId: taggedAudio.id,
                  rationale: "Matched Friday Jumu'ah theme with Surah Al-Kahf recitation.",
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );

    const prevGem = process.env.GEMINI_API_KEY;
    const prevProv = process.env.AI_PROVIDER;
    const prevAiKey = process.env.AI_API_KEY;
    process.env.GEMINI_API_KEY = "";
    process.env.AI_PROVIDER = "openai";
    process.env.AI_API_KEY = "sk-test-openai";

    try {
      const aiPkg = await recommendDailyPackage({
        gregorianDate: "2026-11-27",
        useAi: true,
        aiFetchImpl: mockAiFetch,
      });
      expect(aiPkg.usedAi).toBe(true);
      expect(aiPkg.perspective.wishesMessage).toContain("Jumu'ah Mubarak");
      expect(aiPkg.recommendedAudio?.id).toBe(taggedAudio.id);

      // Direct AI audio finder test
      const mockAudioFindFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    selectedAudioId: taggedAudio.id,
                    recommendedSurahNumber: 18,
                    reason: "Surah Al-Kahf is sunnah on Jumu'ah.",
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        );

      const found = await findAudioForContext({
        query: "Friday reflection and light",
        tags: ["jumuah"],
        useAi: true,
        aiFetchImpl: mockAudioFindFetch,
      });
      expect(found.usedAi).toBe(true);
      expect(found.selectedAudio?.id).toBe(taggedAudio.id);
      expect(found.recommendedSurahNumber).toBe(18);
    } finally {
      process.env.GEMINI_API_KEY = prevGem;
      process.env.AI_PROVIDER = prevProv;
      process.env.AI_API_KEY = prevAiKey;
    }

    // Native Gemini API format test
    const prevGeminiKey = process.env.GEMINI_API_KEY;
    const prevGeminiProv = process.env.AI_PROVIDER;
    process.env.GEMINI_API_KEY = "AIzaTestGeminiKey";
    process.env.AI_PROVIDER = "gemini";
    try {
      const mockGeminiFetch: typeof fetch = async (input, init) => {
        expect(String(input)).toContain("generativelanguage.googleapis.com");
        expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIzaTestGeminiKey");
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        selectedAudioId: taggedAudio.id,
                        recommendedSurahNumber: 18,
                        reason: "Selected by Gemini for Friday Jumu'ah.",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      };

      const geminiFound = await findAudioForContext({
        query: "Jumu'ah recitation",
        tags: ["jumuah"],
        useAi: true,
        aiFetchImpl: mockGeminiFetch,
      });
      expect(geminiFound.usedAi).toBe(true);
      expect(geminiFound.selectedAudio?.id).toBe(taggedAudio.id);
      expect(geminiFound.reason).toContain("Gemini");
    } finally {
      process.env.GEMINI_API_KEY = prevGeminiKey;
      process.env.AI_PROVIDER = prevGeminiProv;
    }

    // Generate broadcast message from tagged audio (deterministic fallback)
    const generated = await generateBroadcastMessageFromAudio({
      audioUrl: taggedAudio.audioUrl,
      audioTitle: taggedAudio.title,
      audioPerformer: taggedAudio.performer,
      useAi: false,
    });
    expect(generated.usedAi).toBe(false);
    expect(generated.tags).toEqual(expect.arrayContaining(["jumuah", "hope", "salah"]));
    expect(generated.messageBody).toContain(taggedAudio.title);
    expect(generated.contentId).not.toBeNull();

    // Telegram Surah List query & inline keyboard builder
    const pageData = await listSavedSurahAudioPage(0, 8);
    expect(pageData.items.some((item) => item.id === taggedAudio.id)).toBe(true);
    const kb = buildSurahListKeyboard(pageData.items, pageData.page, pageData.totalPages);
    expect(kb.inline_keyboard.length).toBeGreaterThanOrEqual(1);
    const flatButtons = kb.inline_keyboard.flat();
    expect(
      flatButtons.some((btn) => "callback_data" in btn && btn.callback_data === `surah:send:${taggedAudio.id}`)
    ).toBe(true);
  });
});
