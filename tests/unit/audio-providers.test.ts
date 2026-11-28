import { describe, expect, it } from "vitest";
import {
  fetchAyatAudioFromApi,
  fetchDuaAudioFromApi,
  fetchSurahAudioFromApi,
} from "@/services/audio-providers/client";

describe("Quran Surah, Ayat & Dua Audio API providers", () => {
  it("fetches Surah audio metadata and CDN stream URL", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          code: 200,
          data: { englishName: "Al-Kahf" },
        }),
        { status: 200 }
      );

    const res = await fetchSurahAudioFromApi(18, "ar.alafasy", mockFetch);
    expect(res.title).toContain("Al-Kahf");
    expect(res.audioUrl).toBe("https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/18.mp3");
    expect(res.category).toBe("SURAH");
  });

  it("fetches Ayat audio URL from AlQuran Cloud API", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          code: 200,
          data: {
            audio: "https://cdn.islamic.network/quran/audio/128/ar.alafasy/6096.mp3",
            surah: { englishName: "Ash-Sharh" },
          },
        }),
        { status: 200 }
      );

    const res = await fetchAyatAudioFromApi(94, 5, "ar.alafasy", mockFetch);
    expect(res.title).toBe("Ash-Sharh (94:5)");
    expect(res.audioUrl).toContain("6096.mp3");
    expect(res.category).toBe("TILAWAT");
  });

  it("fetches Dua audio from configured external API and verified Quranic Duas", async () => {
    const prevUrl = process.env.DUA_AUDIO_API_URL;
    process.env.DUA_AUDIO_API_URL = "https://example.com/api/duas";

    try {
      const mockFetch: typeof fetch = async (input) => {
        const url = String(input);
        if (url.startsWith("https://example.com/api/duas")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  title: "Morning Adhkar Dua",
                  audioUrl: "https://example.com/audio/morning-dua.mp3",
                  performer: "External Dua API",
                  tags: ["morning", "dua"],
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            code: 200,
            data: {
              audio: "https://cdn.islamic.network/quran/audio/128/ar.alafasy/293.mp3",
              surah: { englishName: "Al-Baqarah" },
            },
          }),
          { status: 200 }
        );
      };

      const items = await fetchDuaAudioFromApi({ query: "forgiveness", fetchImpl: mockFetch });
      expect(items.some((i) => i.title === "Morning Adhkar Dua")).toBe(true);
      expect(items.some((i) => i.category === "DUA" && i.source === "alquran-cloud")).toBe(true);
    } finally {
      process.env.DUA_AUDIO_API_URL = prevUrl;
    }
  });
});
