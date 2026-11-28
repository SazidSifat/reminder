import { AudioCategory, AudioStorageProvider, ContentStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { audioReferenceSchema, deleteStoredAudioFile } from "@/lib/audio-storage";

export const audioAssetInputSchema = z.object({
  title: z.string().min(2).max(200),
  performer: z.string().max(200).optional().nullable(),
  category: z.nativeEnum(AudioCategory).default(AudioCategory.TILAWAT),
  storageProvider: z.nativeEnum(AudioStorageProvider).default(AudioStorageProvider.LOCAL),
  storageKey: z.string().min(1).max(300),
  audioUrl: audioReferenceSchema,
  mimeType: z.string().min(1).max(100).default("audio/mpeg"),
  sizeBytes: z.number().int().min(1).default(1),
  tags: z.array(z.string().min(1)).default([]),
  surahNumber: z.number().int().min(1).max(114).optional().nullable(),
  ayatRange: z.string().max(50).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  status: z.nativeEnum(ContentStatus).default(ContentStatus.APPROVED),
});

export type AudioAssetInput = z.infer<typeof audioAssetInputSchema>;

export async function listAudioAssets(params: {
  search?: string;
  category?: AudioCategory;
  status?: ContentStatus;
  tag?: string;
}) {
  const where: Prisma.AudioAssetWhereInput = {
    ...(params.category ? { category: params.category } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.tag ? { tags: { has: params.tag.toLowerCase() } } : {}),
    ...(params.search
      ? {
          OR: [
            { title: { contains: params.search, mode: "insensitive" } },
            { performer: { contains: params.search, mode: "insensitive" } },
            { description: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  return prisma.audioAsset.findMany({
    where,
    orderBy: [{ updatedAt: "desc" }],
  });
}

export async function createAudioAsset(input: AudioAssetInput) {
  return prisma.audioAsset.create({
    data: {
      ...input,
      performer: input.performer || null,
      surahNumber: input.surahNumber ?? null,
      ayatRange: input.ayatRange || null,
      description: input.description || null,
      tags: Array.from(new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))),
    },
  });
}

export async function updateAudioAsset(id: string, input: Partial<AudioAssetInput>) {
  const existing = await prisma.audioAsset.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");

  return prisma.audioAsset.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.performer !== undefined ? { performer: input.performer || null } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.tags !== undefined
        ? { tags: Array.from(new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))) }
        : {}),
      ...(input.surahNumber !== undefined ? { surahNumber: input.surahNumber ?? null } : {}),
      ...(input.ayatRange !== undefined ? { ayatRange: input.ayatRange || null } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
  });
}

export async function deleteAudioAsset(id: string) {
  const existing = await prisma.audioAsset.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");

  if (existing.audioUrl.startsWith("/api/audio/")) {
    const filename = existing.audioUrl.slice("/api/audio/".length);
    await deleteStoredAudioFile(filename);
  }
  return prisma.audioAsset.delete({ where: { id } });
}
