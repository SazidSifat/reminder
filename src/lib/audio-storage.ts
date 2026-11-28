import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import { isR2Configured } from "./env";

export const MAX_AUDIO_BYTES = 45 * 1024 * 1024; // 45 MB (Telegram Bot API upload limit is 50 MB)
const R2_PREFIX = "r2--";
const R2_KEY_FOLDER = "audio";

const ALLOWED_EXTENSIONS = new Map<string, string>([
  [".mp3", "audio/mpeg"],
  [".m4a", "audio/mp4"],
  [".mp4", "audio/mp4"],
  [".ogg", "audio/ogg"],
  [".oga", "audio/ogg"],
  [".opus", "audio/ogg"],
  [".wav", "audio/wav"],
]);

const ALLOWED_MIME_TO_EXT = new Map<string, string>([
  ["audio/mpeg", ".mp3"],
  ["audio/mp3", ".mp3"],
  ["audio/mp4", ".m4a"],
  ["audio/x-m4a", ".m4a"],
  ["audio/aac", ".m4a"],
  ["audio/ogg", ".ogg"],
  ["audio/opus", ".ogg"],
  ["audio/wav", ".wav"],
  ["audio/x-wav", ".wav"],
  ["audio/wave", ".wav"],
]);

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

export const audioReferenceSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith("/api/audio/")) {
        const name = val.slice("/api/audio/".length);
        return SAFE_FILENAME_RE.test(name) && !name.includes("..");
      }
      try {
        const u = new URL(val);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Must be an uploaded /api/audio/... file or a valid http(s) audio URL" }
  );

function getR2BucketName(): string {
  const bucket = process.env.R2_BUCKET_NAME?.trim().replace(/^["']|["']$/g, "") || "";
  if (!bucket) {
    throw new Error("R2_BUCKET_NAME is not configured");
  }
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error(
      `Invalid R2_BUCKET_NAME "${bucket}". Cloudflare R2 bucket names may only use lowercase letters (a-z), numbers (0-9), and hyphens (-), not underscores (_).`
    );
  }
  return bucket;
}

function getR2Client(): { client: S3Client; bucket: string } {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Cloudflare R2 credentials are not configured");
  }

  const bucket = getR2BucketName();
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return { client, bucket };
}

export function getAudioStorageDir(): string {
  return process.env.AUDIO_STORAGE_DIR?.trim() || path.join(process.cwd(), "storage", "audio");
}

export async function ensureAudioStorageDir(): Promise<string> {
  const dir = getAudioStorageDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export function getMimeTypeForFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return ALLOWED_EXTENSIONS.get(ext) || "application/octet-stream";
}

export function sanitizeAudioFilename(filename: string): string {
  const base = path.basename(filename);
  if (!SAFE_FILENAME_RE.test(base) || base.includes("..")) {
    throw new Error("Invalid audio filename");
  }
  return base;
}

export function isR2AudioFilename(filename: string): boolean {
  return sanitizeAudioFilename(filename).startsWith(R2_PREFIX);
}

export function toR2StorageKey(filename: string): string {
  const safe = sanitizeAudioFilename(filename);
  const rawName = safe.startsWith(R2_PREFIX) ? safe.slice(R2_PREFIX.length) : safe;
  return `${R2_KEY_FOLDER}/${rawName}`;
}

export async function saveUploadedAudioFile(input: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  s3ClientOverride?: S3Client;
}): Promise<{
  filename: string;
  storageKey: string;
  storageProvider: "R2" | "LOCAL";
  url: string;
  sizeBytes: number;
  mimeType: string;
}> {
  if (input.buffer.byteLength === 0) {
    throw new Error("Audio file is empty");
  }
  if (input.buffer.byteLength > MAX_AUDIO_BYTES) {
    throw new Error("Audio file exceeds the 45 MB Telegram upload limit");
  }

  const origExt = path.extname(input.originalName || "").toLowerCase();
  const normalizedMime = input.mimeType.split(";")[0]?.trim().toLowerCase() || "";
  const resolvedExt =
    (origExt && ALLOWED_EXTENSIONS.has(origExt) ? origExt : undefined) ||
    ALLOWED_MIME_TO_EXT.get(normalizedMime);

  if (!resolvedExt) {
    throw new Error("Unsupported audio format. Allowed formats: MP3, M4A, OGG/OPUS, WAV.");
  }

  const contentType = ALLOWED_EXTENSIONS.get(resolvedExt) || normalizedMime || "audio/mpeg";
  const baseFilename = `${Date.now()}-${randomUUID()}${resolvedExt}`;

  if (isR2Configured() || input.s3ClientOverride) {
    const storageKey = `${R2_KEY_FOLDER}/${baseFilename}`;
    const r2 = input.s3ClientOverride
      ? { client: input.s3ClientOverride, bucket: "daily-noor-test" }
      : getR2Client();

    await r2.client.send(
      new PutObjectCommand({
        Bucket: r2.bucket,
        Key: storageKey,
        Body: input.buffer,
        ContentType: contentType,
      })
    );

    const routeFilename = `${R2_PREFIX}${baseFilename}`;
    const publicBase = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "");
    const url = publicBase ? `${publicBase}/${storageKey}` : `/api/audio/${routeFilename}`;

    return {
      filename: routeFilename,
      storageKey,
      storageProvider: "R2",
      url,
      sizeBytes: input.buffer.byteLength,
      mimeType: contentType,
    };
  }

  const dir = await ensureAudioStorageDir();
  const filePath = path.join(dir, baseFilename);
  await fs.writeFile(filePath, input.buffer);

  return {
    filename: baseFilename,
    storageKey: baseFilename,
    storageProvider: "LOCAL",
    url: `/api/audio/${baseFilename}`,
    sizeBytes: input.buffer.byteLength,
    mimeType: contentType,
  };
}

export async function readAudioBuffer(
  filename: string,
  s3ClientOverride?: S3Client
): Promise<{ buffer: Buffer; mimeType: string; sizeBytes: number }> {
  const safe = sanitizeAudioFilename(filename);
  const mimeType = getMimeTypeForFilename(safe);

  if (isR2AudioFilename(safe)) {
    const key = toR2StorageKey(safe);
    const r2 = s3ClientOverride
      ? { client: s3ClientOverride, bucket: "daily-noor-test" }
      : getR2Client();
    const obj = await r2.client.send(new GetObjectCommand({ Bucket: r2.bucket, Key: key }));
    if (!obj.Body) {
      throw new Error("R2 audio object body is empty");
    }
    const bytes = await obj.Body.transformToByteArray();
    const buffer = Buffer.from(bytes);
    return { buffer, mimeType: obj.ContentType || mimeType, sizeBytes: buffer.byteLength };
  }

  const dir = getAudioStorageDir();
  const fullPath = path.join(dir, safe);
  const buffer = await fs.readFile(fullPath);
  return { buffer, mimeType, sizeBytes: buffer.byteLength };
}

export async function getStoredAudioFilePath(filename: string): Promise<string> {
  const safe = sanitizeAudioFilename(filename);
  const dir = getAudioStorageDir();
  const fullPath = path.join(dir, safe);
  await fs.access(fullPath);
  return fullPath;
}

export async function deleteStoredAudioFile(
  filename: string,
  s3ClientOverride?: S3Client
): Promise<void> {
  const safe = sanitizeAudioFilename(filename);
  if (isR2AudioFilename(safe)) {
    const key = toR2StorageKey(safe);
    const r2 = s3ClientOverride
      ? { client: s3ClientOverride, bucket: "daily-noor-test" }
      : getR2Client();
    await r2.client.send(new DeleteObjectCommand({ Bucket: r2.bucket, Key: key })).catch(() => {});
    return;
  }

  const dir = getAudioStorageDir();
  const fullPath = path.join(dir, safe);
  await fs.unlink(fullPath).catch(() => {});
}

export type ResolvedTelegramAudio =
  | { type: "file"; filePath: string; fileName: string }
  | { type: "buffer"; buffer: Buffer; fileName: string }
  | { type: "url"; url: string };

export async function resolveAudioForTelegram(
  audioUrl?: string | null,
  s3ClientOverride?: S3Client
): Promise<ResolvedTelegramAudio | null> {
  const trimmed = audioUrl?.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/api/audio/")) {
    const filename = sanitizeAudioFilename(trimmed.slice("/api/audio/".length));
    if (isR2AudioFilename(filename)) {
      const { buffer } = await readAudioBuffer(filename, s3ClientOverride);
      const cleanName = filename.slice(R2_PREFIX.length);
      return { type: "buffer", buffer, fileName: cleanName };
    }
    const filePath = await getStoredAudioFilePath(filename);
    return { type: "file", filePath, fileName: filename };
  }

  return { type: "url", url: trimmed };
}
