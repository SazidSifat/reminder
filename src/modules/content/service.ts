import { ContentStatus, ContentType, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { audioReferenceSchema } from "@/lib/audio-storage";

export const contentInputSchema = z.object({
  title: z.string().min(2).max(200),
  contentType: z.nativeEnum(ContentType),
  arabicText: z.string().max(4000).optional().nullable(),
  translationBn: z.string().max(4000).optional().nullable(),
  translationEn: z.string().max(4000).optional().nullable(),
  reflection: z.string().max(2000).optional().nullable(),
  sourceReference: z.string().max(300).optional().nullable(),
  sourceUrl: z.string().url().optional().nullable().or(z.literal("")),
  surahNumber: z.number().int().min(1).max(114).optional().nullable(),
  ayatRange: z.string().max(50).optional().nullable(),
  hadithCollection: z.string().max(200).optional().nullable(),
  hadithReference: z.string().max(200).optional().nullable(),
  audioUrl: audioReferenceSchema.optional().nullable().or(z.literal("")),
  audioTitle: z.string().max(200).optional().nullable(),
  audioPerformer: z.string().max(200).optional().nullable(),
  status: z.nativeEnum(ContentStatus).default(ContentStatus.DRAFT),
  tagIds: z.array(z.string()).default([]),
  tagNames: z.array(z.string()).default([]),
});

export type ContentInput = z.infer<typeof contentInputSchema>;

function slugifyTag(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function resolveTagIds(tagIds: string[], tagNames: string[]): Promise<string[]> {
  const ids = new Set(tagIds.filter(Boolean));
  for (const rawName of tagNames) {
    const cleanName = rawName.trim();
    if (!cleanName) continue;
    const slug = slugifyTag(cleanName);
    if (!slug) continue;
    const tag = await prisma.tag.upsert({
      where: { slug },
      update: {},
      create: { name: cleanName, slug },
    });
    ids.add(tag.id);
  }
  return Array.from(ids);
}

export async function listContents(params: {
  search?: string;
  contentType?: ContentType;
  status?: ContentStatus;
  tagSlug?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));

  const where: Prisma.ContentWhereInput = {
    ...(params.contentType ? { contentType: params.contentType } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.tagSlug
      ? { tags: { some: { tag: { slug: params.tagSlug } } } }
      : {}),
    ...(params.search
      ? {
          OR: [
            { title: { contains: params.search, mode: "insensitive" } },
            { translationEn: { contains: params.search, mode: "insensitive" } },
            { translationBn: { contains: params.search, mode: "insensitive" } },
            { sourceReference: { contains: params.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: {
        tags: { include: { tag: true } },
      },
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.content.count({ where }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function createContent(input: ContentInput) {
  const resolvedTagIds = await resolveTagIds(input.tagIds, input.tagNames);

  return prisma.content.create({
    data: {
      title: input.title,
      contentType: input.contentType,
      arabicText: input.arabicText || null,
      translationBn: input.translationBn || null,
      translationEn: input.translationEn || null,
      reflection: input.reflection || null,
      sourceReference: input.sourceReference || null,
      sourceUrl: input.sourceUrl || null,
      surahNumber: input.surahNumber ?? null,
      ayatRange: input.ayatRange || null,
      hadithCollection: input.hadithCollection || null,
      hadithReference: input.hadithReference || null,
      audioUrl: input.audioUrl || null,
      audioTitle: input.audioTitle || null,
      audioPerformer: input.audioPerformer || null,
      status: input.status,
      tags: resolvedTagIds.length
        ? { create: resolvedTagIds.map((tagId) => ({ tagId })) }
        : undefined,
    },
    include: { tags: { include: { tag: true } } },
  });
}

export async function updateContent(id: string, input: Partial<ContentInput>) {
  const existing = await prisma.content.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");

  const resolvedTagIds =
    input.tagIds !== undefined || input.tagNames !== undefined
      ? await resolveTagIds(input.tagIds ?? [], input.tagNames ?? [])
      : undefined;

  return prisma.$transaction(async (tx) => {
    if (resolvedTagIds !== undefined) {
      await tx.contentTag.deleteMany({ where: { contentId: id } });
      if (resolvedTagIds.length > 0) {
        await tx.contentTag.createMany({
          data: resolvedTagIds.map((tagId) => ({ contentId: id, tagId })),
        });
      }
    }

    return tx.content.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.contentType !== undefined ? { contentType: input.contentType } : {}),
        ...(input.arabicText !== undefined ? { arabicText: input.arabicText || null } : {}),
        ...(input.translationBn !== undefined ? { translationBn: input.translationBn || null } : {}),
        ...(input.translationEn !== undefined ? { translationEn: input.translationEn || null } : {}),
        ...(input.reflection !== undefined ? { reflection: input.reflection || null } : {}),
        ...(input.sourceReference !== undefined ? { sourceReference: input.sourceReference || null } : {}),
        ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl || null } : {}),
        ...(input.surahNumber !== undefined ? { surahNumber: input.surahNumber ?? null } : {}),
        ...(input.ayatRange !== undefined ? { ayatRange: input.ayatRange || null } : {}),
        ...(input.hadithCollection !== undefined ? { hadithCollection: input.hadithCollection || null } : {}),
        ...(input.hadithReference !== undefined ? { hadithReference: input.hadithReference || null } : {}),
        ...(input.audioUrl !== undefined ? { audioUrl: input.audioUrl || null } : {}),
        ...(input.audioTitle !== undefined ? { audioTitle: input.audioTitle || null } : {}),
        ...(input.audioPerformer !== undefined ? { audioPerformer: input.audioPerformer || null } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: { tags: { include: { tag: true } } },
    });
  });
}

export async function deleteContent(id: string) {
  const existing = await prisma.content.findUnique({ where: { id } });
  if (!existing) throw new Error("NOT_FOUND");
  return prisma.content.delete({ where: { id } });
}

export async function listTags() {
  return prisma.tag.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { contents: true } } },
  });
}

export async function createTag(name: string, description?: string) {
  const slug = slugifyTag(name);
  if (!slug) throw new Error("Invalid tag name");
  return prisma.tag.upsert({
    where: { slug },
    update: { name: name.trim(), description: description ?? null },
    create: { name: name.trim(), slug, description: description ?? null },
  });
}

/**
 * Optional import from AlQuran Cloud public API into DRAFT status for admin review.
 */
export async function importQuranAyahAsDraft(
  surahNumber: number,
  ayahNumber: number,
  fetchImpl: typeof fetch = fetch
) {
  const url = `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/editions/quran-uthmani,en.asad,bn.bengali,ar.alafasy`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Quran provider returned HTTP ${res.status}`);
  }

  const payload = (await res.json()) as {
    code: number;
    data?: Array<{
      text: string;
      audio?: string;
      surah?: { number: number; englishName: string };
      numberInSurah?: number;
      edition?: { identifier: string };
    }>;
  };

  if (!payload.data || payload.data.length === 0) {
    throw new Error("No ayah data returned from provider");
  }

  const arabic = payload.data.find((d) => d.edition?.identifier === "quran-uthmani");
  const english = payload.data.find((d) => d.edition?.identifier === "en.asad");
  const bangla = payload.data.find((d) => d.edition?.identifier === "bn.bengali");
  const audioEdition = payload.data.find((d) => d.edition?.identifier === "ar.alafasy");
  const surahName = arabic?.surah?.englishName ?? `Surah ${surahNumber}`;

  return createContent({
    title: `${surahName} (${surahNumber}:${ayahNumber})`,
    contentType: ContentType.QURAN_AYAT,
    arabicText: arabic?.text ?? null,
    translationEn: english?.text ?? null,
    translationBn: bangla?.text ?? null,
    reflection: null,
    sourceReference: `${surahName} (${surahNumber}:${ayahNumber})`,
    sourceUrl: `https://quran.com/${surahNumber}/${ayahNumber}`,
    surahNumber,
    ayatRange: String(ayahNumber),
    audioUrl: audioEdition?.audio ?? null,
    audioTitle: audioEdition?.audio ? `${surahName} (${surahNumber}:${ayahNumber})` : null,
    audioPerformer: audioEdition?.audio ? "Mishary Rashid Alafasy" : null,
    status: ContentStatus.DRAFT,
    tagIds: [],
    tagNames: [],
  });
}
