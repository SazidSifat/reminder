import {
  BroadcastStatus,
  BroadcastTargetMode,
  ContentStatus,
  JobStatus,
  Prisma,
  TemplateType,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { audioReferenceSchema } from "@/lib/audio-storage";
import { formatGregorianDate, nowInTimezone } from "@/lib/timezone";
import { resolveCalendarDay } from "@/modules/calendar/service";
import { getEventsMatchingDay } from "@/modules/events/service";
import { resolveDailyPerspective } from "@/modules/perspective/service";
import { generateBroadcastCopyForAudioWithAi } from "@/services/ai/client";
import { getTemplateByType, renderTemplateMessage } from "@/modules/templates/service";

export const createBroadcastSchema = z
  .object({
    title: z.string().min(2).max(200),
    contentId: z.string().optional().nullable(),
    messageBody: z.string().max(4000).optional().default(""),
    templateType: z.nativeEnum(TemplateType).default(TemplateType.BROADCAST),
    targetMode: z.nativeEnum(BroadcastTargetMode).default(BroadcastTargetMode.ALL_ACTIVE),
    action: z.enum(["DRAFT", "SEND_NOW", "SCHEDULE", "TEST_ADMIN"]).default("DRAFT"),
    scheduledFor: z.string().datetime().optional().nullable(),
    confirmLiveBroadcast: z.boolean().default(false),
    audioUrl: audioReferenceSchema.optional().nullable().or(z.literal("")),
    audioTitle: z.string().max(200).optional().nullable(),
    audioPerformer: z.string().max(200).optional().nullable(),
    linkUrl: z.string().url().optional().nullable().or(z.literal("")),
  })
  .refine(
    (data) =>
      data.messageBody.trim().length > 0 ||
      Boolean(data.audioUrl?.trim()) ||
      Boolean(data.contentId),
    {
      message: "Provide a message body, an audio file/URL, or attach approved content.",
    }
  );

export type CreateBroadcastInput = z.infer<typeof createBroadcastSchema>;

export async function listBroadcasts(params: { page?: number; pageSize?: number; status?: BroadcastStatus }) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const where: Prisma.BroadcastWhereInput = params.status ? { status: params.status } : {};

  const [items, total] = await Promise.all([
    prisma.broadcast.findMany({
      where,
      include: {
        content: { select: { id: true, title: true, status: true } },
        _count: { select: { jobs: true, deliveryLogs: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.broadcast.count({ where }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function renderBroadcastPreview(input: {
  title: string;
  messageBody: string;
  contentId?: string | null;
  templateType?: TemplateType;
}) {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const tpl = await getTemplateByType(input.templateType ?? TemplateType.BROADCAST);

  if (input.contentId) {
    const content = await prisma.content.findUnique({ where: { id: input.contentId } });
    if (content) {
      const ref =
        content.sourceReference ||
        [content.hadithCollection, content.hadithReference].filter(Boolean).join(" — ");
      return renderTemplateMessage(
        tpl,
        {
          title: input.title || content.title,
          arabic_text: content.arabicText,
          translation_bn: content.translationBn,
          translation_en: content.translationEn,
          reflection: input.messageBody || content.reflection,
          reference: ref,
        },
        { language: settings?.defaultLanguage ?? "both", escapeHtml: true }
      );
    }
  }

  return renderTemplateMessage(
    tpl,
    {
      title: input.title,
      reflection: input.messageBody,
    },
    { language: settings?.defaultLanguage ?? "both", escapeHtml: true }
  );
}

export async function createAndMaybeQueueBroadcast(input: CreateBroadcastInput) {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });

  let attachedAudioUrl: string | null = null;
  let attachedAudioTitle: string | null = null;
  let attachedAudioPerformer: string | null = null;

  if (input.contentId) {
    const content = await prisma.content.findUnique({ where: { id: input.contentId } });
    if (!content) throw new Error("Selected content does not exist");
    if (input.action !== "DRAFT" && content.status !== ContentStatus.APPROVED) {
      throw new Error("Only APPROVED content can be used in live or scheduled broadcasts.");
    }
    attachedAudioUrl = content.audioUrl;
    attachedAudioTitle = content.audioTitle || content.title;
    attachedAudioPerformer = content.audioPerformer;
  }

  const resolvedAudioUrl = input.audioUrl || attachedAudioUrl || null;
  const resolvedAudioTitle = input.audioTitle || attachedAudioTitle || (resolvedAudioUrl ? input.title : null);
  const resolvedAudioPerformer = input.audioPerformer || attachedAudioPerformer || null;

  const isLiveAll =
    (input.action === "SEND_NOW" || input.action === "SCHEDULE") &&
    input.targetMode === BroadcastTargetMode.ALL_ACTIVE;

  if (isLiveAll && !input.confirmLiveBroadcast) {
    throw new Error("Explicit confirmation is required before sending or scheduling a live broadcast.");
  }

  if (isLiveAll && process.env.NODE_ENV === "test" && process.env.TELEGRAM_MODE === "live") {
    throw new Error("Live broadcasts are blocked during automated tests.");
  }

  const renderedText = await renderBroadcastPreview({
    title: input.title,
    messageBody: input.messageBody,
    contentId: input.contentId,
    templateType: input.templateType,
  });

  if (input.action === "TEST_ADMIN") {
    const adminChatId = settings?.adminTestChatId?.trim() || process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (!adminChatId) {
      throw new Error("Admin test chat ID is not configured in Settings.");
    }

    const broadcast = await prisma.broadcast.create({
      data: {
        title: input.title,
        contentId: input.contentId ?? null,
        messageBody: renderedText,
        templateType: input.templateType,
        status: BroadcastStatus.PROCESSING,
        targetMode: BroadcastTargetMode.ADMIN_TEST,
        confirmedAt: new Date(),
        estimatedRecipients: 1,
        audioUrl: resolvedAudioUrl,
        audioTitle: resolvedAudioTitle,
        audioPerformer: resolvedAudioPerformer,
        linkUrl: input.linkUrl || null,
      },
    });

    await prisma.messageJob.create({
      data: {
        idempotencyKey: `bcast:${broadcast.id}:admin:${adminChatId}`,
        broadcastId: broadcast.id,
        telegramChatId: adminChatId,
        messageText: renderedText,
        audioUrl: resolvedAudioUrl,
        audioTitle: resolvedAudioTitle,
        audioPerformer: resolvedAudioPerformer,
        linkUrl: input.linkUrl || null,
        status: JobStatus.PENDING,
        maxAttempts: settings?.defaultRetryLimit ?? 3,
        scheduledFor: new Date(),
      },
    });

    return broadcast;
  }

  const activeSubscribersCount = await prisma.subscriber.count({ where: { isActive: true } });

  if (input.action === "DRAFT") {
    return prisma.broadcast.create({
      data: {
        title: input.title,
        contentId: input.contentId ?? null,
        messageBody: renderedText,
        templateType: input.templateType,
        status: BroadcastStatus.DRAFT,
        targetMode: input.targetMode,
        estimatedRecipients: activeSubscribersCount,
        audioUrl: resolvedAudioUrl,
        audioTitle: resolvedAudioTitle,
        audioPerformer: resolvedAudioPerformer,
        linkUrl: input.linkUrl || null,
      },
    });
  }

  const scheduledFor =
    input.action === "SCHEDULE" && input.scheduledFor ? new Date(input.scheduledFor) : new Date();

  const initialStatus =
    input.action === "SCHEDULE" ? BroadcastStatus.SCHEDULED : BroadcastStatus.PROCESSING;

  const broadcast = await prisma.broadcast.create({
    data: {
      title: input.title,
      contentId: input.contentId ?? null,
      messageBody: renderedText,
      templateType: input.templateType,
      status: initialStatus,
      targetMode: input.targetMode,
      scheduledFor,
      confirmedAt: new Date(),
      estimatedRecipients: activeSubscribersCount,
      audioUrl: resolvedAudioUrl,
      audioTitle: resolvedAudioTitle,
      audioPerformer: resolvedAudioPerformer,
      linkUrl: input.linkUrl || null,
    },
  });

  if (input.action === "SEND_NOW") {
    await enqueueBroadcastJobs(broadcast.id);
  }

  return broadcast;
}

export async function enqueueBroadcastJobs(broadcastId: string) {
  const broadcast = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
  if (!broadcast) throw new Error("NOT_FOUND");
  if (broadcast.status === BroadcastStatus.CANCELLED) return 0;

  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const maxAttempts = settings?.defaultRetryLimit ?? 3;

  const subscribers = await prisma.subscriber.findMany({
    where: { isActive: true },
    select: { id: true, telegramChatId: true },
  });

  if (subscribers.length === 0) {
    await prisma.broadcast.update({
      where: { id: broadcastId },
      data: { status: BroadcastStatus.COMPLETED, estimatedRecipients: 0 },
    });
    return 0;
  }

  await prisma.$transaction(async (tx) => {
    await tx.broadcast.update({
      where: { id: broadcastId },
      data: {
        status: BroadcastStatus.PROCESSING,
        estimatedRecipients: subscribers.length,
      },
    });

    await tx.messageJob.createMany({
      data: subscribers.map((sub) => ({
        idempotencyKey: `bcast:${broadcast.id}:sub:${sub.id}`,
        broadcastId: broadcast.id,
        subscriberId: sub.id,
        telegramChatId: sub.telegramChatId,
        messageText: broadcast.messageBody,
        audioUrl: broadcast.audioUrl,
        audioTitle: broadcast.audioTitle,
        audioPerformer: broadcast.audioPerformer,
        linkUrl: broadcast.linkUrl,
        status: JobStatus.PENDING,
        maxAttempts,
        scheduledFor: broadcast.scheduledFor ?? new Date(),
      })),
      skipDuplicates: true,
    });
  });

  return subscribers.length;
}

export async function cancelBroadcast(broadcastId: string) {
  const broadcast = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
  if (!broadcast) throw new Error("NOT_FOUND");
  if (broadcast.status === BroadcastStatus.COMPLETED) {
    throw new Error("Completed broadcasts cannot be cancelled.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.messageJob.updateMany({
      where: { broadcastId, status: JobStatus.PENDING },
      data: { status: JobStatus.CANCELLED },
    });
    return tx.broadcast.update({
      where: { id: broadcastId },
      data: { status: BroadcastStatus.CANCELLED },
    });
  });
}

export async function generateBroadcastMessageFromAudio(input: {
  audioUrl?: string | null;
  audioTitle?: string | null;
  audioPerformer?: string | null;
  tags?: string[];
  useAi?: boolean;
  aiFetchImpl?: typeof fetch;
}): Promise<{
  title: string;
  messageBody: string;
  contentId: string | null;
  tags: string[];
  usedAi: boolean;
}> {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const timezone = settings?.timezone || process.env.APP_TIMEZONE || "Asia/Dhaka";
  const language = settings?.defaultLanguage ?? "both";
  const todayGregorian = formatGregorianDate(nowInTimezone(timezone));

  const [dayInfo, audioAsset, approvedContents] = await Promise.all([
    resolveCalendarDay(todayGregorian),
    input.audioUrl
      ? prisma.audioAsset.findFirst({ where: { audioUrl: input.audioUrl } })
      : Promise.resolve(null),
    prisma.content.findMany({
      where: { status: ContentStatus.APPROVED },
      include: { tags: { include: { tag: true } } },
    }),
  ]);

  const matchingEvents = await getEventsMatchingDay(dayInfo, timezone);
  const perspective = resolveDailyPerspective(dayInfo, matchingEvents, language);

  const effectiveTags = Array.from(
    new Set([
      ...(audioAsset?.tags ?? []),
      ...(input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    ])
  );
  const searchTags = effectiveTags.length > 0 ? effectiveTags : perspective.recommendedTags;

  const effectiveTitle =
    input.audioTitle?.trim() || audioAsset?.title || "Audio Tilawat & Reminder";
  const effectivePerformer = input.audioPerformer?.trim() || audioAsset?.performer || null;
  const surahNum = audioAsset?.surahNumber ?? null;

  // Match best APPROVED content by Surah number + audio tag overlap
  let matchedContent: (typeof approvedContents)[number] | null = null;
  if (approvedContents.length > 0) {
    const tagSet = new Set(searchTags.map((t) => t.toLowerCase()));
    const scored = approvedContents.map((c) => {
      let score = 0;
      if (surahNum && c.surahNumber === surahNum) score += 6;
      for (const ct of c.tags) {
        if (tagSet.has(ct.tag.slug.toLowerCase())) score += 2;
      }
      return { content: c, score };
    });
    scored.sort((a, b) => b.score - a.score);
    if (scored[0] && scored[0].score > 0) {
      matchedContent = scored[0].content;
    }
  }

  const shouldTryAi =
    input.useAi ?? Boolean(settings?.aiRecommendationEnabled || settings?.aiWishesEnabled);

  if (shouldTryAi) {
    const aiCopy = await generateBroadcastCopyForAudioWithAi({
      audioTitle: effectiveTitle,
      audioPerformer: effectivePerformer,
      category: audioAsset?.category ?? null,
      tags: searchTags,
      hijriDateLabel: perspective.hijriDateLabel,
      weekday: perspective.weekday,
      dayPhilosophy: perspective.philosophy,
      language,
      contentCandidates: approvedContents.map((c) => ({
        id: c.id,
        title: c.title,
        type: c.contentType,
        tags: c.tags.map((t) => t.tag.slug),
        reference: c.sourceReference,
        surahNumber: c.surahNumber,
      })),
      fetchImpl: input.aiFetchImpl,
    });

    if (aiCopy) {
      const aiContentId =
        aiCopy.selectedContentId &&
        approvedContents.some((c) => c.id === aiCopy.selectedContentId)
          ? aiCopy.selectedContentId
          : matchedContent?.id ?? null;
      return {
        title: aiCopy.title,
        messageBody: aiCopy.messageBody,
        contentId: aiContentId,
        tags: searchTags,
        usedAi: true,
      };
    }
  }

  const tagSummary = searchTags.slice(0, 4).map((t) => `#${t}`).join(" ");
  const performerLine = effectivePerformer ? ` (${effectivePerformer})` : "";
  const bnBody = `আসসালামু আলাইকুম। আজ ${perspective.hijriDateLabel}। "${effectiveTitle}"${performerLine} তিলাওয়াত/দোয়াটি মন দিয়ে শুনুন এবং আজকের এই বরকতময় সময়ে আল্লাহর স্মরণে হৃদয়কে প্রশান্ত রাখুন।`;
  const enBody = `Assalamu Alaikum. Today is ${perspective.hijriDateLabel}. Take a peaceful moment to listen to "${effectiveTitle}"${performerLine}. ${perspective.philosophy}`;

  const bodyParts: string[] = [];
  if (language !== "en") bodyParts.push(bnBody);
  if (language !== "bn") bodyParts.push(enBody);
  if (tagSummary) bodyParts.push(`Topics: ${tagSummary}`);

  return {
    title: `${effectiveTitle} — ${perspective.weekday} Reflection`,
    messageBody: bodyParts.join("\n\n"),
    contentId: matchedContent?.id ?? null,
    tags: searchTags,
    usedAi: false,
  };
}
