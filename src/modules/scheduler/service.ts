import {
  BroadcastStatus,
  ConflictPolicy,
  ContentSelectionMode,
  ContentStatus,
  DeliveryStatus,
  JobStatus,
  MessageJob,
  OccurrenceStatus,
  Prisma,
  RecurrenceType,
  WorkerStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  formatGregorianDate,
  formatReadableGregorian,
  formatTimeHHmm,
  getWeekdayIndex,
  nowInTimezone,
  parseLocalDateAndTimeToUtc,
} from "@/lib/timezone";
import { resolveCalendarDay, syncGregorianMonth } from "@/modules/calendar/service";
import { getEventsMatchingDay } from "@/modules/events/service";
import {
  getAllApprovedContents,
  resolveEventConflicts,
  selectBestContentForEvent,
} from "@/modules/matching/service";
import { getTemplateByType, renderTemplateMessage } from "@/modules/templates/service";
import { findAudioForContext, resolveDailyPerspective } from "@/modules/perspective/service";
import { deactivateTelegramSubscriber } from "@/modules/subscribers/service";
import { enqueueBroadcastJobs } from "@/modules/broadcasts/service";
import { TelegramTransport, getTelegramTransport } from "@/services/telegram/client";

export async function recoverAbandonedJobs(staleMinutes = 10): Promise<number> {
  const cutoff = new Date(Date.now() - staleMinutes * 60_000);
  const res = await prisma.messageJob.updateMany({
    where: {
      status: JobStatus.PROCESSING,
      lockedAt: { lt: cutoff },
    },
    data: {
      status: JobStatus.PENDING,
      lockedAt: null,
      lockedBy: null,
      lastError: "Recovered abandoned processing job after worker timeout/restart",
    },
  });
  if (res.count > 0) {
    logger.warn("Recovered abandoned processing jobs", { count: res.count });
  }
  return res.count;
}

export async function evaluateDueOccurrences(nowUtc: Date = new Date()): Promise<{
  createdOccurrences: number;
  createdJobs: number;
  issuesRecorded: number;
}> {
  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const timezone = settings?.timezone || process.env.APP_TIMEZONE || "Asia/Dhaka";
  const localNow = nowInTimezone(timezone, nowUtc);
  const todayGregorian = formatGregorianDate(localNow);
  const currentHHmm = formatTimeHHmm(localNow);

  const dayInfo = await resolveCalendarDay(todayGregorian);
  const hijriLabel = `${dayInfo.hijriDay} ${dayInfo.hijriMonthNameEn} ${dayInfo.hijriYear} AH`;
  const gregorianLabel = formatReadableGregorian(todayGregorian, timezone);

  // Also queue any due SCHEDULED broadcasts regardless of automationEnabled (admin explicitly scheduled them)
  const dueBroadcasts = await prisma.broadcast.findMany({
    where: {
      status: BroadcastStatus.SCHEDULED,
      scheduledFor: { lte: nowUtc },
    },
  });
  for (const bcast of dueBroadcasts) {
    await enqueueBroadcastJobs(bcast.id);
  }

  if (!settings?.automationEnabled) {
    return { createdOccurrences: 0, createdJobs: 0, issuesRecorded: 0 };
  }

  const [matchingEvents, enabledSchedules, approvedContents, activeSubscribers] = await Promise.all([
    getEventsMatchingDay(dayInfo, timezone),
    prisma.schedule.findMany({
      where: { enabled: true },
      include: {
        content: { include: { tags: { include: { tag: true } } } },
        event: {
          include: {
            assignedContents: {
              orderBy: { sortOrder: "asc" },
              include: { content: { include: { tags: { include: { tag: true } } } } },
            },
          },
        },
      },
    }),
    getAllApprovedContents(),
    prisma.subscriber.findMany({
      where: { isActive: true },
      select: { id: true, telegramChatId: true },
    }),
  ]);

  // Filter events whose delivery time is now due
  const dueEvents = matchingEvents.filter((ev) => ev.deliveryTime <= currentHHmm);
  const resolvedEvents = resolveEventConflicts(
    dueEvents,
    settings.conflictPolicy ?? ConflictPolicy.HIGHEST_PRIORITY
  );

  let createdOccurrences = 0;
  let createdJobs = 0;
  let issuesRecorded = 0;

  if (settings.conflictPolicy === ConflictPolicy.COMBINE && resolvedEvents.length > 1) {
    const combinedKey = `combined:${todayGregorian}:${resolvedEvents.map((e) => e.id).join("+")}`;
    const existing = await prisma.eventOccurrence.findUnique({ where: { occurrenceKey: combinedKey } });
    if (!existing) {
      const parts: string[] = [];
      let chosenContentId: string | null = null;
      const missingReasons: string[] = [];

      for (const ev of resolvedEvents) {
        const match = selectBestContentForEvent(ev, approvedContents, {
          duplicateAvoidanceDays: settings.duplicateAvoidanceDays,
          now: nowUtc,
        });
        if (!match.content) {
          missingReasons.push(match.reason ?? `No content for ${ev.name}`);
          continue;
        }
        chosenContentId = chosenContentId ?? match.content.id;
        const tpl = await getTemplateByType(ev.templateType);
        const ref =
          match.content.sourceReference ||
          [match.content.hadithCollection, match.content.hadithReference]
            .filter(Boolean)
            .join(" — ");
        parts.push(
          renderTemplateMessage(
            tpl,
            {
              event_name: ev.name,
              hijri_date: hijriLabel,
              gregorian_date: gregorianLabel,
              title: match.content.title,
              arabic_text: match.content.arabicText,
              translation_bn: match.content.translationBn,
              translation_en: match.content.translationEn,
              reflection: match.content.reflection,
              reference: ref,
            },
            { language: settings.defaultLanguage, escapeHtml: true }
          )
        );
      }

      if (parts.length === 0) {
        await prisma.eventOccurrence.create({
          data: {
            occurrenceKey: combinedKey,
            eventId: resolvedEvents[0]!.id,
            occurrenceDate: todayGregorian,
            hijriDateLabel: hijriLabel,
            status: OccurrenceStatus.ISSUE,
            issueReason: missingReasons.join("; "),
            scheduledFor: nowUtc,
          },
        });
        issuesRecorded += 1;
      } else {
        const combinedMessage = parts.join("\n\n──────────────\n\n");
        const created = await persistOccurrenceAndJobs({
          occurrenceKey: combinedKey,
          eventId: resolvedEvents[0]!.id,
          occurrenceDate: todayGregorian,
          hijriDateLabel: hijriLabel,
          contentId: chosenContentId,
          renderedMessage: combinedMessage,
          scheduledFor: nowUtc,
          subscribers: activeSubscribers,
          maxAttempts: settings.defaultRetryLimit,
        });
        createdOccurrences += 1;
        createdJobs += created;
      }
    }
  } else {
    for (const ev of resolvedEvents) {
      const occurrenceKey = `event:${ev.id}:${todayGregorian}`;
      const existing = await prisma.eventOccurrence.findUnique({ where: { occurrenceKey } });
      if (existing) continue;

      const match = selectBestContentForEvent(ev, approvedContents, {
        duplicateAvoidanceDays: settings.duplicateAvoidanceDays,
        now: nowUtc,
      });

      if (!match.content) {
        await prisma.eventOccurrence.create({
          data: {
            occurrenceKey,
            eventId: ev.id,
            occurrenceDate: todayGregorian,
            hijriDateLabel: hijriLabel,
            status: OccurrenceStatus.ISSUE,
            issueReason: match.reason ?? `No approved matching content for "${ev.name}"`,
            scheduledFor: parseLocalDateAndTimeToUtc(todayGregorian, ev.deliveryTime, timezone),
          },
        });
        issuesRecorded += 1;
        continue;
      }

      const tpl = await getTemplateByType(ev.templateType);
      const ref =
        match.content.sourceReference ||
        [match.content.hadithCollection, match.content.hadithReference].filter(Boolean).join(" — ");
      const renderedMessage = renderTemplateMessage(
        tpl,
        {
          event_name: ev.name,
          hijri_date: hijriLabel,
          gregorian_date: gregorianLabel,
          title: match.content.title,
          arabic_text: match.content.arabicText,
          translation_bn: match.content.translationBn,
          translation_en: match.content.translationEn,
          reflection: match.content.reflection,
          reference: ref,
        },
        { language: settings.defaultLanguage, escapeHtml: true }
      );

      const scheduledFor = parseLocalDateAndTimeToUtc(todayGregorian, ev.deliveryTime, timezone);
      const audioFinder = !match.content.audioUrl
        ? await findAudioForContext({
            tags: ev.topicTags,
            eventName: ev.name,
            surahNumber: match.content.surahNumber,
            avoidanceDays: settings.duplicateAvoidanceDays,
            now: nowUtc,
            useAi: settings.aiRecommendationEnabled,
          })
        : null;
      const matchedAudio = audioFinder?.selectedAudio ?? null;
      if (matchedAudio) {
        await prisma.audioAsset.update({
          where: { id: matchedAudio.id },
          data: { lastDeliveredAt: nowUtc, deliveryCount: { increment: 1 } },
        });
      }

      const created = await persistOccurrenceAndJobs({
        occurrenceKey,
        eventId: ev.id,
        occurrenceDate: todayGregorian,
        hijriDateLabel: hijriLabel,
        contentId: match.content.id,
        renderedMessage,
        audioUrl: match.content.audioUrl || matchedAudio?.audioUrl || null,
        audioTitle: match.content.audioTitle || matchedAudio?.title || match.content.title,
        audioPerformer: match.content.audioPerformer || matchedAudio?.performer || null,
        linkUrl: match.content.sourceUrl,
        scheduledFor,
        subscribers: activeSubscribers,
        maxAttempts: settings.defaultRetryLimit,
      });
      createdOccurrences += 1;
      createdJobs += created;
    }
  }

  // Evaluate standalone schedules (daily reminders, custom recurring schedules)
  const weekday = getWeekdayIndex(todayGregorian, timezone);
  for (const sched of enabledSchedules) {
    if (sched.timeOfDay > currentHHmm) continue;
    if (sched.recurrenceType === RecurrenceType.WEEKLY && sched.dayOfWeek !== weekday) continue;
    if (
      sched.recurrenceType === RecurrenceType.MONTHLY_GREGORIAN &&
      sched.dayOfMonth !== dayInfo.gregorianDay
    ) {
      continue;
    }

    const occurrenceKey = `schedule:${sched.id}:${todayGregorian}`;
    const existing = await prisma.eventOccurrence.findUnique({ where: { occurrenceKey } });
    if (existing) continue;

    // Match content via explicit schedule.contentId (must be APPROVED) or topic tags
    const syntheticEvent = {
      id: sched.id,
      name: sched.name,
      priority: 50,
      topicTags: sched.topicTags,
      contentSelectionMode:
        sched.contentId && sched.content?.status === ContentStatus.APPROVED
          ? ContentSelectionMode.MANUAL
          : ContentSelectionMode.TOPIC_MATCH,
      assignedContents:
        sched.content && sched.content.status === ContentStatus.APPROVED
          ? [{ sortOrder: 0, content: sched.content }]
          : [],
    };

    const match = selectBestContentForEvent(syntheticEvent, approvedContents, {
      duplicateAvoidanceDays: settings.duplicateAvoidanceDays,
      now: nowUtc,
    });

    const scheduledFor = parseLocalDateAndTimeToUtc(todayGregorian, sched.timeOfDay, sched.timezone);

    if (!match.content) {
      await prisma.eventOccurrence.create({
        data: {
          occurrenceKey,
          scheduleId: sched.id,
          occurrenceDate: todayGregorian,
          hijriDateLabel: hijriLabel,
          status: OccurrenceStatus.ISSUE,
          issueReason: match.reason ?? `No approved content available for schedule "${sched.name}"`,
          scheduledFor,
        },
      });
      issuesRecorded += 1;
      continue;
    }

    const tpl = await getTemplateByType(sched.templateType);
    const ref =
      match.content.sourceReference ||
      [match.content.hadithCollection, match.content.hadithReference].filter(Boolean).join(" — ");
    const renderedMessage = renderTemplateMessage(
      tpl,
      {
        event_name: sched.name,
        hijri_date: hijriLabel,
        gregorian_date: gregorianLabel,
        title: match.content.title,
        arabic_text: match.content.arabicText,
        translation_bn: match.content.translationBn,
        translation_en: match.content.translationEn,
        reflection: match.content.reflection,
        reference: ref,
      },
      { language: settings.defaultLanguage, escapeHtml: true }
    );

    const perspective = resolveDailyPerspective(dayInfo, matchingEvents, settings.defaultLanguage);
    const audioFinder = !match.content.audioUrl
      ? await findAudioForContext({
          tags: Array.from(new Set([...sched.topicTags, ...perspective.recommendedTags])),
          dayPhilosophy: perspective.philosophy,
          eventName: sched.name,
          surahNumber: match.content.surahNumber,
          avoidanceDays: settings.duplicateAvoidanceDays,
          now: nowUtc,
          useAi: settings.aiRecommendationEnabled,
        })
      : null;
    const matchedAudio = audioFinder?.selectedAudio ?? null;
    if (matchedAudio) {
      await prisma.audioAsset.update({
        where: { id: matchedAudio.id },
        data: { lastDeliveredAt: nowUtc, deliveryCount: { increment: 1 } },
      });
    }

    const created = await persistOccurrenceAndJobs({
      occurrenceKey,
      scheduleId: sched.id,
      occurrenceDate: todayGregorian,
      hijriDateLabel: hijriLabel,
      contentId: match.content.id,
      renderedMessage,
      audioUrl: match.content.audioUrl || matchedAudio?.audioUrl || null,
      audioTitle: match.content.audioTitle || matchedAudio?.title || match.content.title,
      audioPerformer: match.content.audioPerformer || matchedAudio?.performer || null,
      linkUrl: match.content.sourceUrl,
      scheduledFor,
      subscribers: activeSubscribers,
      maxAttempts: settings.defaultRetryLimit,
    });

    await prisma.schedule.update({
      where: { id: sched.id },
      data: { lastRunAt: nowUtc },
    });

    createdOccurrences += 1;
    createdJobs += created;
  }

  return { createdOccurrences, createdJobs, issuesRecorded };
}

async function persistOccurrenceAndJobs(input: {
  occurrenceKey: string;
  eventId?: string;
  scheduleId?: string;
  occurrenceDate: string;
  hijriDateLabel: string;
  contentId: string | null;
  renderedMessage: string;
  audioUrl?: string | null;
  audioTitle?: string | null;
  audioPerformer?: string | null;
  linkUrl?: string | null;
  scheduledFor: Date;
  subscribers: Array<{ id: string; telegramChatId: string }>;
  maxAttempts: number;
}): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const occurrence = await tx.eventOccurrence.create({
      data: {
        occurrenceKey: input.occurrenceKey,
        eventId: input.eventId ?? null,
        scheduleId: input.scheduleId ?? null,
        occurrenceDate: input.occurrenceDate,
        hijriDateLabel: input.hijriDateLabel,
        status: OccurrenceStatus.GENERATED,
        contentId: input.contentId,
        renderedMessage: input.renderedMessage,
        scheduledFor: input.scheduledFor,
      },
    });

    if (input.contentId) {
      await tx.content.update({
        where: { id: input.contentId },
        data: {
          lastDeliveredAt: new Date(),
          deliveryCount: { increment: 1 },
        },
      });
    }

    if (input.subscribers.length === 0) {
      return 0;
    }

    const res = await tx.messageJob.createMany({
      data: input.subscribers.map((sub) => ({
        idempotencyKey: `occ:${occurrence.id}:sub:${sub.id}`,
        occurrenceId: occurrence.id,
        subscriberId: sub.id,
        telegramChatId: sub.telegramChatId,
        messageText: input.renderedMessage,
        audioUrl: input.audioUrl ?? null,
        audioTitle: input.audioTitle ?? null,
        audioPerformer: input.audioPerformer ?? null,
        linkUrl: input.linkUrl ?? null,
        status: JobStatus.PENDING,
        maxAttempts: input.maxAttempts,
        scheduledFor: input.scheduledFor,
      })),
      skipDuplicates: true,
    });

    return res.count;
  });
}

export async function claimPendingJobs(workerId: string, batchSize = 25): Promise<MessageJob[]> {
  const now = new Date();
  return prisma.$queryRaw<MessageJob[]>(Prisma.sql`
    UPDATE "MessageJob"
    SET "status" = 'PROCESSING'::"JobStatus",
        "lockedAt" = ${now},
        "lockedBy" = ${workerId},
        "updatedAt" = ${now}
    WHERE "id" IN (
      SELECT "id" FROM "MessageJob"
      WHERE "status" = 'PENDING'::"JobStatus"
        AND "scheduledFor" <= ${now}
        AND ("nextRetryAt" IS NULL OR "nextRetryAt" <= ${now})
      ORDER BY "scheduledFor" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *;
  `);
}

export async function processPendingJobs(
  workerId: string,
  transport: TelegramTransport = getTelegramTransport(),
  batchSize = 25
): Promise<{ processed: number; sent: number; retried: number; failed: number }> {
  const jobs = await claimPendingJobs(workerId, batchSize);
  if (jobs.length === 0) {
    return { processed: 0, sent: 0, retried: 0, failed: 0 };
  }

  const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
  const ratePerSec = Math.max(1, settings?.deliveryRatePerSecond ?? 20);
  const delayMs = Math.floor(1000 / ratePerSec);

  let sent = 0;
  let retried = 0;
  let failed = 0;

  const affectedBroadcastIds = new Set<string>();

  for (const job of jobs) {
    if (job.broadcastId) affectedBroadcastIds.add(job.broadcastId);

    const ackTarget = job.broadcastId
      ? { type: "broadcast" as const, id: job.broadcastId }
      : job.occurrenceId
        ? { type: "occurrence" as const, id: job.occurrenceId }
        : undefined;

    const result = await transport.sendMessage({
      chatId: job.telegramChatId,
      htmlText: job.messageText,
      audioUrl: job.audioUrl,
      audioTitle: job.audioTitle,
      audioPerformer: job.audioPerformer,
      linkUrl: job.linkUrl,
      ackTarget,
    });

    if (result.ok) {
      await prisma.$transaction(async (tx) => {
        await tx.messageJob.update({
          where: { id: job.id },
          data: {
            status: JobStatus.SENT,
            sentAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            telegramMessageId: result.messageId ?? null,
            lastError: null,
          },
        });

        await tx.deliveryLog.upsert({
          where: { deliveryKey: `job:${job.id}:sent` },
          update: {},
          create: {
            deliveryKey: `job:${job.id}:sent`,
            jobId: job.id,
            subscriberId: job.subscriberId,
            telegramChatId: job.telegramChatId,
            occurrenceId: job.occurrenceId,
            broadcastId: job.broadcastId,
            status: DeliveryStatus.SENT,
            telegramMessageId: result.messageId ?? null,
          },
        });

        if (job.subscriberId) {
          await tx.subscriber.update({
            where: { id: job.subscriberId },
            data: {
              lastDeliveredAt: new Date(),
              totalDelivered: { increment: 1 },
            },
          });
        }
      });
      sent += 1;
    } else if (result.isBlockedOrDeactivated) {
      await deactivateTelegramSubscriber(job.telegramChatId, { blockedBot: true });
      await prisma.$transaction(async (tx) => {
        await tx.messageJob.update({
          where: { id: job.id },
          data: {
            status: JobStatus.FAILED,
            attempts: { increment: 1 },
            lockedAt: null,
            lockedBy: null,
            lastError: result.errorMessage ?? "Subscriber blocked or deactivated bot",
          },
        });

        await tx.deliveryLog.upsert({
          where: { deliveryKey: `job:${job.id}:failed` },
          update: {},
          create: {
            deliveryKey: `job:${job.id}:failed`,
            jobId: job.id,
            subscriberId: job.subscriberId,
            telegramChatId: job.telegramChatId,
            occurrenceId: job.occurrenceId,
            broadcastId: job.broadcastId,
            status: DeliveryStatus.FAILED,
            errorCode: result.errorCode ?? "403",
            errorMessage: result.errorMessage ?? "Bot blocked by user",
          },
        });
      });
      failed += 1;
    } else {
      const nextAttempt = job.attempts + 1;
      const shouldRetry = nextAttempt < job.maxAttempts;

      if (shouldRetry) {
        const backoffSeconds =
          result.retryAfterSeconds ?? Math.min(300, Math.pow(2, nextAttempt) * 15);
        const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);

        await prisma.messageJob.update({
          where: { id: job.id },
          data: {
            status: JobStatus.PENDING,
            attempts: nextAttempt,
            nextRetryAt,
            lockedAt: null,
            lockedBy: null,
            lastError: result.errorMessage ?? "Transient delivery failure",
          },
        });
        retried += 1;
      } else {
        await prisma.$transaction(async (tx) => {
          await tx.messageJob.update({
            where: { id: job.id },
            data: {
              status: JobStatus.FAILED,
              attempts: nextAttempt,
              lockedAt: null,
              lockedBy: null,
              lastError: result.errorMessage ?? "Max retries exceeded",
            },
          });

          await tx.deliveryLog.upsert({
            where: { deliveryKey: `job:${job.id}:failed` },
            update: {},
            create: {
              deliveryKey: `job:${job.id}:failed`,
              jobId: job.id,
              subscriberId: job.subscriberId,
              telegramChatId: job.telegramChatId,
              occurrenceId: job.occurrenceId,
              broadcastId: job.broadcastId,
              status: DeliveryStatus.FAILED,
              errorCode: result.errorCode ?? "ERR",
              errorMessage: result.errorMessage ?? "Max retries exceeded",
            },
          });
        });
        failed += 1;
      }
    }

    if (delayMs > 0 && jobs.length > 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  for (const broadcastId of affectedBroadcastIds) {
    await refreshBroadcastProgress(broadcastId);
  }

  return { processed: jobs.length, sent, retried, failed };
}

export async function refreshBroadcastProgress(broadcastId: string) {
  const [sentCount, failedCount, pendingOrProcessingCount] = await Promise.all([
    prisma.messageJob.count({ where: { broadcastId, status: JobStatus.SENT } }),
    prisma.messageJob.count({ where: { broadcastId, status: JobStatus.FAILED } }),
    prisma.messageJob.count({
      where: { broadcastId, status: { in: [JobStatus.PENDING, JobStatus.PROCESSING] } },
    }),
  ]);

  let status: BroadcastStatus = BroadcastStatus.PROCESSING;
  if (pendingOrProcessingCount === 0) {
    if (failedCount === 0) {
      status = BroadcastStatus.COMPLETED;
    } else if (sentCount > 0) {
      status = BroadcastStatus.PARTIALLY_FAILED;
    } else {
      status = BroadcastStatus.FAILED;
    }
  }

  await prisma.broadcast.update({
    where: { id: broadcastId },
    data: { sentCount, failedCount, status },
  });
}

export async function updateWorkerHeartbeat(input: {
  workerId: string;
  status: WorkerStatus;
  telegramMode: "mock" | "live";
  telegramConnected: boolean;
  lastSchedulerRunAt?: Date;
  lastCalendarSyncAt?: Date;
}) {
  const activeJobsCount = await prisma.messageJob.count({
    where: { status: { in: [JobStatus.PENDING, JobStatus.PROCESSING] } },
  });

  return prisma.workerHeartbeat.upsert({
    where: { workerId: input.workerId },
    update: {
      status: input.status,
      telegramMode: input.telegramMode,
      telegramConnected: input.telegramConnected,
      lastBeatAt: new Date(),
      activeJobsCount,
      ...(input.lastSchedulerRunAt ? { lastSchedulerRunAt: input.lastSchedulerRunAt } : {}),
      ...(input.lastCalendarSyncAt ? { lastCalendarSyncAt: input.lastCalendarSyncAt } : {}),
    },
    create: {
      workerId: input.workerId,
      status: input.status,
      telegramMode: input.telegramMode,
      telegramConnected: input.telegramConnected,
      lastBeatAt: new Date(),
      activeJobsCount,
      lastSchedulerRunAt: input.lastSchedulerRunAt ?? null,
      lastCalendarSyncAt: input.lastCalendarSyncAt ?? null,
    },
  });
}

export async function runSchedulerOnce(options: {
  workerId?: string;
  transport?: TelegramTransport;
  syncCalendar?: boolean;
  now?: Date;
} = {}) {
  const workerId = options.workerId ?? "daily-noor-worker-once";
  const transport = options.transport ?? getTelegramTransport();
  const now = options.now ?? new Date();

  const recovered = await recoverAbandonedJobs();

  if (options.syncCalendar) {
    const settings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    const tz = settings?.timezone || "Asia/Dhaka";
    const local = nowInTimezone(tz, now);
    await syncGregorianMonth(local.year, local.month);
    const nextMonth = local.plus({ months: 1 });
    await syncGregorianMonth(nextMonth.year, nextMonth.month);
  }

  const evaluation = await evaluateDueOccurrences(now);
  const delivery = await processPendingJobs(workerId, transport);
  const conn = await transport.testConnection();

  await updateWorkerHeartbeat({
    workerId,
    status: WorkerStatus.HEALTHY,
    telegramMode: conn.mode,
    telegramConnected: conn.connected,
    lastSchedulerRunAt: now,
    ...(options.syncCalendar ? { lastCalendarSyncAt: now } : {}),
  });

  return { recovered, evaluation, delivery, connection: conn };
}
