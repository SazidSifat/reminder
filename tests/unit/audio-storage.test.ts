import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import {
  audioReferenceSchema,
  deleteStoredAudioFile,
  resolveAudioForTelegram,
  saveUploadedAudioFile,
} from "@/lib/audio-storage";
import { createBroadcastSchema } from "@/modules/broadcasts/service";

describe("Direct audio upload & Telegram resolution", () => {
  const tempDir = path.join(os.tmpdir(), `daily-noor-audio-test-${Date.now()}`);
  const prevDir = process.env.AUDIO_STORAGE_DIR;
  const prevR2Account = process.env.R2_ACCOUNT_ID;

  beforeAll(() => {
    process.env.R2_ACCOUNT_ID = "";
  });

  afterAll(async () => {
    process.env.AUDIO_STORAGE_DIR = prevDir;
    process.env.R2_ACCOUNT_ID = prevR2Account;
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("saves uploaded MP3 and resolves it to a local file for Telegram InputFile", async () => {
    process.env.AUDIO_STORAGE_DIR = tempDir;

    const saved = await saveUploadedAudioFile({
      buffer: Buffer.from("ID3-fake-mp3-data"),
      originalName: "surah-ar-rahman.mp3",
      mimeType: "audio/mpeg",
    });

    expect(saved.url).toMatch(/^\/api\/audio\/.+\.mp3$/);
    expect(audioReferenceSchema.safeParse(saved.url).success).toBe(true);

    const resolved = await resolveAudioForTelegram(saved.url);
    expect(resolved?.type).toBe("file");
    if (resolved?.type === "file") {
      expect(resolved.fileName).toBe(saved.filename);
      const bytes = await fs.readFile(resolved.filePath);
      expect(bytes.toString()).toBe("ID3-fake-mp3-data");
    }

    await deleteStoredAudioFile(saved.filename);
    await expect(resolveAudioForTelegram(saved.url)).rejects.toThrow();
  });

  it("rejects unsupported file formats and path traversal attempts", async () => {
    process.env.AUDIO_STORAGE_DIR = tempDir;

    await expect(
      saveUploadedAudioFile({
        buffer: Buffer.from("executable"),
        originalName: "payload.exe",
        mimeType: "application/octet-stream",
      })
    ).rejects.toThrow(/Unsupported audio format/i);

    expect(audioReferenceSchema.safeParse("/api/audio/../../etc/passwd").success).toBe(false);
    expect(audioReferenceSchema.safeParse("https://cdn.example.com/tilawat.mp3").success).toBe(true);
  });

  it("allows audio-only broadcasts without requiring messageBody", () => {
    const parsed = createBroadcastSchema.safeParse({
      title: "Morning Tilawat",
      messageBody: "",
      audioUrl: "/api/audio/12345.mp3",
      audioTitle: "Surah Al-Mulk",
      audioPerformer: "Reciter",
    });
    expect(parsed.success).toBe(true);
  });
});
