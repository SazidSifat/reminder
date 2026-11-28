import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BroadcastTargetMode,
  CalendarType,
  ContentSelectionMode,
  ContentStatus,
  EventType,
  JobStatus,
  RecurrenceType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/modules/auth/password";
import { checkLoginRateLimit, resetLoginRateLimit } from "@/modules/auth/rate-limit";
import { GET as getEventsApi } from "@/app/api/events/route";
import { createEvent } from "@/modules/events/service";
import {
  resolveCalendarDay,
  syncGregorianMonth,
  upsertCalendarOverride,
} from "@/modules/calendar/service";
import {
  handleAmeenAckCallback,
  handleBotStartCommand,
  handleBotStopCommand,
  TelegramTransport,
} from "@/services/telegram/client";
import { createAndMaybeQueueBroadcast } from "@/modules/broadcasts/service";
import { processPendingJobs, recoverAbandonedJobs, runSchedulerOnce } from "@/modules/scheduler/service";
import { NextRequest } from "next/server";

// Mock NextAuth session check for API unauthorized request test
vi.mock("@/modules/auth/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

describe("Integration workflows against PostgreSQL", () => {
  const testRunPrefix = `test-${Date.now()}`;
  const createdEventIds: string[] = [];
  const createdSubscriberIds: string[] = [];
  const createdBroadcastIds: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    // Clean up test records
    if (createdBroadcastIds.length > 0) {
      await prisma.deliveryLog.deleteMany({ where: { broadcastId: { in: createdBroadcastIds } } });
      await prisma.messageJob.deleteMany({ where: { broadcastId: { in: createdBroadcastIds } } });
      await prisma.broadcast.deleteMany({ where: { id: { in: createdBroadcastIds } } });
    }
    if (createdEventIds.length > 0) {
      await prisma.eventOccurrence.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    }
    if (createdSubscriberIds.length > 0) {
      await prisma.deliveryLog.deleteMany({ where: { subscriberId: { in: createdSubscriberIds } } });
      await prisma.messageJob.deleteMany({ where: { subscriberId: { in: createdSubscriberIds } } });
      await prisma.subscriber.deleteMany({ where: { id: { in: createdSubscriberIds } } });
    }
    await prisma.calendarOverride.deleteMany({ where: { gregorianDate: "2099-01-15" } });
    await prisma.calendarDay.deleteMany({ where: { gregorianYear: 2099, gregorianMonth: 1 } });
    await prisma.$disconnect();
  });

  it("hashes and verifies admin password and enforces login rate limiting", async () => {
    const hash = await hashPassword("DailyNoorSecret123!");
    expect(await verifyPassword("DailyNoorSecret123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);

    const key = `login:test-${testRunPrefix}`;
    resetLoginRateLimit(key);
    for (let i = 0; i < 10; i++) {
      expect(checkLoginRateLimit(key).allowed).toBe(true);
    }
    expect(checkLoginRateLimit(key).allowed).toBe(false);
    resetLoginRateLimit(key);
  });

  it("rejects unauthorized API requests with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/events");
    const res = await getEventsApi(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.ok).toBe(false);
  });

  it("preserves manual Hijri calendar overrides during mocked AlAdhan sync", async () => {
    await upsertCalendarOverride({
      gregorianDate: "2099-01-15",
      hijriDay: 2,
      hijriMonth: 9,
      hijriYear: 1522,
      note: "Local moon sighting test",
      isObserved: true,
    });

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          code: 200,
          status: "OK",
          data: [
            {
              gregorian: {
                date: "15-01-2099",
                day: "15",
                month: { number: 1, en: "January" },
                year: "2099",
                weekday: { en: "Thursday" },
              },
              hijri: {
                date: "01-09-1522",
                day: "01",
                month: { number: 9, en: "Ramadan", ar: "رَمَضَان", days: 30 },
                year: "1522",
              },
            },
          ],
        }),
        { status: 200 }
      );

    const syncRes = await syncGregorianMonth(2099, 1, { fetchImpl: mockFetch });
    expect(syncRes.source).toBe("aladhan");

    const resolved = await resolveCalendarDay("2099-01-15");
    expect(resolved.hijriDay).toBe(2); // Override preserved!
    expect(resolved.isObserved).toBe(true);
    expect(resolved.isCalculated).toBe(false);
  });

  it("handles Telegram /start, /stop, and prevents duplicate subscriber records", async () => {
    const chatId = `${testRunPrefix}-chat-100`;
    await handleBotStartCommand({ chatId, username: "testuser", firstName: "Ahmad" });
    await handleBotStartCommand({ chatId, username: "testuser", firstName: "Ahmad" });

    const matches = await prisma.subscriber.findMany({ where: { telegramChatId: chatId } });
    expect(matches.length).toBe(1);
    expect(matches[0]!.isActive).toBe(true);
    createdSubscriberIds.push(matches[0]!.id);

    await handleBotStopCommand(chatId);
    const updated = await prisma.subscriber.findUnique({ where: { telegramChatId: chatId } });
    expect(updated?.isActive).toBe(false);

    // Reactivate for downstream scheduler test
    await handleBotStartCommand({ chatId, username: "testuser", firstName: "Ahmad" });
    const reactivated = await prisma.subscriber.findUnique({ where: { telegramChatId: chatId } });
    expect(reactivated?.isActive).toBe(true);
  });

  it("enforces broadcast confirmation and prevents duplicate jobs on re-run", async () => {
    await expect(
      createAndMaybeQueueBroadcast({
        title: `${testRunPrefix} Unconfirmed`,
        messageBody: "Should fail without confirmation",
        targetMode: BroadcastTargetMode.ALL_ACTIVE,
        templateType: "BROADCAST",
        action: "SEND_NOW",
        confirmLiveBroadcast: false,
      })
    ).rejects.toThrow(/confirmation is required/i);

    // Create custom event matching today at 00:00 so it is due
    const createdEvent = await createEvent({
      name: `${testRunPrefix} Custom Event`,
      eventType: EventType.CUSTOM,
      calendarType: CalendarType.GREGORIAN,
      recurrenceType: RecurrenceType.DAILY,
      observedDayOffset: 0,
      offsetDays: 0,
      topicTags: ["gratitude"],
      priority: 99,
      deliveryTime: "00:00",
      contentSelectionMode: ContentSelectionMode.TOPIC_MATCH,
      templateType: "CUSTOM_EVENT",
      enabled: true,
      assignedContentIds: [],
    });
    createdEventIds.push(createdEvent.id);

    // Ensure automationEnabled temporarily for this test and restore after
    const prevSettings = await prisma.appSettings.findUnique({ where: { id: "default" } });
    await prisma.appSettings.update({
      where: { id: "default" },
      data: { automationEnabled: true },
    });

    try {
      const mockTransport: TelegramTransport = {
        sendMessage: async () => ({ ok: true, messageId: "mock-msg-1", mode: "mock" }),
        testConnection: async () => ({ connected: true, mode: "mock", botUsername: "MockBot" }),
      };

      const firstRun = await runSchedulerOnce({ transport: mockTransport });
      expect(firstRun.evaluation.createdOccurrences).toBeGreaterThanOrEqual(1);

      const secondRun = await runSchedulerOnce({ transport: mockTransport });
      // Duplicate occurrence & jobs prevented on second run
      expect(secondRun.evaluation.createdOccurrences).toBe(0);
    } finally {
      await prisma.appSettings.update({
        where: { id: "default" },
        data: { automationEnabled: prevSettings?.automationEnabled ?? false },
      });
    }
  });

  it("retries transient Telegram failures and marks permanent failure after maxAttempts", async () => {
    const chatId = `${testRunPrefix}-retry-chat`;
    const sub = await prisma.subscriber.create({
      data: { telegramChatId: chatId, firstName: "Retry Test", isActive: true },
    });
    createdSubscriberIds.push(sub.id);

    const bcast = await prisma.broadcast.create({
      data: {
        title: `${testRunPrefix} Retry Broadcast`,
        messageBody: "Test retry body",
        targetMode: BroadcastTargetMode.ADMIN_TEST,
        status: "PROCESSING",
      },
    });
    createdBroadcastIds.push(bcast.id);

    const job = await prisma.messageJob.create({
      data: {
        idempotencyKey: `${testRunPrefix}:retry-job`,
        broadcastId: bcast.id,
        subscriberId: sub.id,
        telegramChatId: chatId,
        messageText: "Hello retry",
        status: JobStatus.PENDING,
        maxAttempts: 2,
        scheduledFor: new Date(Date.now() - 1000),
      },
    });

    const failingTransport: TelegramTransport = {
      sendMessage: async () => ({
        ok: false,
        mode: "mock",
        errorCode: "429",
        errorMessage: "Too Many Requests",
        retryAfterSeconds: 0,
        isTransient: true,
      }),
      testConnection: async () => ({ connected: true, mode: "mock" }),
    };

    const attempt1 = await processPendingJobs("test-worker", failingTransport, 10);
    expect(attempt1.retried).toBe(1);

    // Simulate nextRetryAt due now
    await prisma.messageJob.update({
      where: { id: job.id },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });

    const attempt2 = await processPendingJobs("test-worker", failingTransport, 10);
    expect(attempt2.failed).toBe(1);

    const finalJob = await prisma.messageJob.findUnique({ where: { id: job.id } });
    expect(finalJob?.status).toBe(JobStatus.FAILED);
    expect(finalJob?.attempts).toBe(2);

    // Abandoned processing job recovery check
    const staleJob = await prisma.messageJob.create({
      data: {
        idempotencyKey: `${testRunPrefix}:stale-job`,
        broadcastId: bcast.id,
        subscriberId: sub.id,
        telegramChatId: chatId,
        messageText: "Stale",
        status: JobStatus.PROCESSING,
        lockedAt: new Date(Date.now() - 20 * 60_000),
        lockedBy: "dead-worker",
      },
    });
    const recoveredCount = await recoverAbandonedJobs(10);
    expect(recoveredCount).toBeGreaterThanOrEqual(1);
    const recoveredJob = await prisma.messageJob.findUnique({ where: { id: staleJob.id } });
    expect(recoveredJob?.status).toBe(JobStatus.PENDING);

    // Ensure DRAFT content cannot be used in live broadcast
    const draftContent = await prisma.content.create({
      data: { title: `${testRunPrefix} Draft`, contentType: "DUA", status: ContentStatus.DRAFT },
    });
    try {
      await expect(
        createAndMaybeQueueBroadcast({
          title: `${testRunPrefix} Draft Broadcast`,
          contentId: draftContent.id,
          messageBody: "Body",
          targetMode: BroadcastTargetMode.ALL_ACTIVE,
          templateType: "BROADCAST",
          action: "SEND_NOW",
          confirmLiveBroadcast: true,
        })
      ).rejects.toThrow(/APPROVED content/);
    } finally {
      await prisma.content.delete({ where: { id: draftContent.id } });
    }

    // Ameen/Read inline button acknowledgment is deduplicated per subscriber & broadcast
    const ack1 = await handleAmeenAckCallback({ kind: "b", targetId: bcast.id, chatId });
    expect(ack1.recorded).toBe(true);
    const ack2 = await handleAmeenAckCallback({ kind: "b", targetId: bcast.id, chatId });
    expect(ack2.recorded).toBe(false);
    expect(ack2.alreadyRecorded).toBe(true);

    const updatedBcast = await prisma.broadcast.findUnique({ where: { id: bcast.id } });
    expect(updatedBcast?.readCount).toBe(1);
  });
});
