-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('BUILTIN_ISLAMIC', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CalendarType" AS ENUM ('GREGORIAN', 'HIJRI');

-- CreateEnum
CREATE TYPE "RecurrenceType" AS ENUM ('ONE_TIME_GREGORIAN', 'DAILY', 'WEEKLY', 'MONTHLY_GREGORIAN', 'ANNUAL_GREGORIAN', 'ANNUAL_HIJRI', 'HIJRI_RANGE');

-- CreateEnum
CREATE TYPE "ContentSelectionMode" AS ENUM ('TOPIC_MATCH', 'MANUAL', 'HYBRID');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('QURAN_AYAT', 'SURAH', 'HADITH', 'DUA', 'ISLAMIC_NOTE', 'MORNING_REMINDER', 'EVENING_REMINDER', 'SPECIAL_ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'APPROVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TemplateType" AS ENUM ('DAILY_REMINDER', 'ISLAMIC_EVENT', 'CUSTOM_EVENT', 'BROADCAST');

-- CreateEnum
CREATE TYPE "ConflictPolicy" AS ENUM ('SEND_ALL', 'HIGHEST_PRIORITY', 'COMBINE');

-- CreateEnum
CREATE TYPE "OccurrenceStatus" AS ENUM ('PENDING', 'GENERATED', 'SKIPPED', 'ISSUE');

-- CreateEnum
CREATE TYPE "BroadcastStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PROCESSING', 'COMPLETED', 'PARTIALLY_FAILED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BroadcastTargetMode" AS ENUM ('ALL_ACTIVE', 'ADMIN_TEST');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "WorkerStatus" AS ENUM ('HEALTHY', 'DEGRADED', 'STOPPED');

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Administrator',
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "appName" TEXT NOT NULL DEFAULT 'Daily Noor',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "defaultLanguage" TEXT NOT NULL DEFAULT 'bn',
    "defaultDeliveryTime" TEXT NOT NULL DEFAULT '06:00',
    "hijriCalculationMethod" INTEGER NOT NULL DEFAULT 1,
    "hijriAdjustment" INTEGER NOT NULL DEFAULT 0,
    "calendarSyncIntervalMinutes" INTEGER NOT NULL DEFAULT 720,
    "botUsername" TEXT,
    "adminTestChatId" TEXT,
    "welcomeMessage" TEXT NOT NULL DEFAULT 'Assalamu Alaikum! Welcome to Daily Noor. You will receive daily Quranic verses, Islamic reminders, and important Hijri calendar notifications here. Send /stop anytime to unsubscribe.',
    "unsubscribeMessage" TEXT NOT NULL DEFAULT 'You have been unsubscribed from Daily Noor reminders. Send /start anytime to rejoin.',
    "automationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultRetryLimit" INTEGER NOT NULL DEFAULT 3,
    "duplicateAvoidanceDays" INTEGER NOT NULL DEFAULT 14,
    "conflictPolicy" "ConflictPolicy" NOT NULL DEFAULT 'HIGHEST_PRIORITY',
    "deliveryRatePerSecond" INTEGER NOT NULL DEFAULT 20,
    "lastCalendarSyncAt" TIMESTAMP(3),
    "lastCalendarSyncStatus" TEXT,
    "lastCalendarSyncError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarDay" (
    "id" TEXT NOT NULL,
    "gregorianDate" TEXT NOT NULL,
    "gregorianDay" INTEGER NOT NULL,
    "gregorianMonth" INTEGER NOT NULL,
    "gregorianYear" INTEGER NOT NULL,
    "weekday" TEXT NOT NULL,
    "hijriDate" TEXT NOT NULL,
    "hijriDay" INTEGER NOT NULL,
    "hijriMonth" INTEGER NOT NULL,
    "hijriMonthNameEn" TEXT NOT NULL,
    "hijriMonthNameAr" TEXT NOT NULL,
    "hijriYear" INTEGER NOT NULL,
    "hijriDaysInMonth" INTEGER NOT NULL DEFAULT 30,
    "isCalculated" BOOLEAN NOT NULL DEFAULT true,
    "calculationMethod" INTEGER NOT NULL DEFAULT 1,
    "adjustment" INTEGER NOT NULL DEFAULT 0,
    "rawPayload" JSONB,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarOverride" (
    "id" TEXT NOT NULL,
    "gregorianDate" TEXT NOT NULL,
    "hijriDay" INTEGER NOT NULL,
    "hijriMonth" INTEGER NOT NULL,
    "hijriYear" INTEGER NOT NULL,
    "hijriMonthNameEn" TEXT NOT NULL,
    "note" TEXT,
    "isObserved" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "eventType" "EventType" NOT NULL DEFAULT 'CUSTOM',
    "calendarType" "CalendarType" NOT NULL DEFAULT 'GREGORIAN',
    "startDate" TEXT,
    "endDate" TEXT,
    "hijriMonth" INTEGER,
    "hijriDay" INTEGER,
    "hijriEndMonth" INTEGER,
    "hijriEndDay" INTEGER,
    "observedDayOffset" INTEGER NOT NULL DEFAULT 0,
    "recurrenceType" "RecurrenceType" NOT NULL DEFAULT 'ONE_TIME_GREGORIAN',
    "recurrenceDayOfWeek" INTEGER,
    "offsetDays" INTEGER NOT NULL DEFAULT 0,
    "topicTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priority" INTEGER NOT NULL DEFAULT 50,
    "deliveryTime" TEXT NOT NULL DEFAULT '06:00',
    "contentSelectionMode" "ContentSelectionMode" NOT NULL DEFAULT 'TOPIC_MATCH',
    "templateType" "TemplateType" NOT NULL DEFAULT 'ISLAMIC_EVENT',
    "isBuiltin" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventContent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventContent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Content" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "contentType" "ContentType" NOT NULL,
    "arabicText" TEXT,
    "translationBn" TEXT,
    "translationEn" TEXT,
    "reflection" TEXT,
    "sourceReference" TEXT,
    "sourceUrl" TEXT,
    "surahNumber" INTEGER,
    "ayatRange" TEXT,
    "hadithCollection" TEXT,
    "hadithReference" TEXT,
    "audioUrl" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "lastDeliveredAt" TIMESTAMP(3),
    "deliveryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentTag" (
    "contentId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "ContentTag_pkey" PRIMARY KEY ("contentId","tagId")
);

-- CreateTable
CREATE TABLE "Subscriber" (
    "id" TEXT NOT NULL,
    "telegramChatId" TEXT NOT NULL,
    "username" TEXT,
    "firstName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "subscribedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unsubscribedAt" TIMESTAMP(3),
    "lastDeliveredAt" TIMESTAMP(3),
    "totalDelivered" INTEGER NOT NULL DEFAULT 0,
    "deactivatedByAdmin" BOOLEAN NOT NULL DEFAULT false,
    "blockedBot" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscriber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "TemplateType" NOT NULL,
    "body" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Schedule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "eventId" TEXT,
    "recurrenceType" "RecurrenceType" NOT NULL DEFAULT 'DAILY',
    "timeOfDay" TEXT NOT NULL DEFAULT '06:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "dayOfWeek" INTEGER,
    "dayOfMonth" INTEGER,
    "topicTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "contentId" TEXT,
    "templateType" "TemplateType" NOT NULL DEFAULT 'DAILY_REMINDER',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventOccurrence" (
    "id" TEXT NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "eventId" TEXT,
    "scheduleId" TEXT,
    "occurrenceDate" TEXT NOT NULL,
    "hijriDateLabel" TEXT,
    "status" "OccurrenceStatus" NOT NULL DEFAULT 'PENDING',
    "issueReason" TEXT,
    "contentId" TEXT,
    "renderedMessage" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventOccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Broadcast" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "contentId" TEXT,
    "messageBody" TEXT NOT NULL,
    "templateType" "TemplateType" NOT NULL DEFAULT 'BROADCAST',
    "status" "BroadcastStatus" NOT NULL DEFAULT 'DRAFT',
    "targetMode" "BroadcastTargetMode" NOT NULL DEFAULT 'ALL_ACTIVE',
    "scheduledFor" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "estimatedRecipients" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "audioUrl" TEXT,
    "linkUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Broadcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageJob" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "occurrenceId" TEXT,
    "broadcastId" TEXT,
    "subscriberId" TEXT,
    "telegramChatId" TEXT NOT NULL,
    "messageText" TEXT NOT NULL,
    "audioUrl" TEXT,
    "linkUrl" TEXT,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "scheduledFor" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "lockedBy" TEXT,
    "nextRetryAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,
    "telegramMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryLog" (
    "id" TEXT NOT NULL,
    "deliveryKey" TEXT NOT NULL,
    "jobId" TEXT,
    "subscriberId" TEXT,
    "telegramChatId" TEXT NOT NULL,
    "occurrenceId" TEXT,
    "broadcastId" TEXT,
    "contentId" TEXT,
    "status" "DeliveryStatus" NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "telegramMessageId" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkerHeartbeat" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "status" "WorkerStatus" NOT NULL DEFAULT 'HEALTHY',
    "telegramMode" TEXT NOT NULL DEFAULT 'mock',
    "telegramConnected" BOOLEAN NOT NULL DEFAULT false,
    "lastBeatAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSchedulerRunAt" TIMESTAMP(3),
    "lastCalendarSyncAt" TIMESTAMP(3),
    "activeJobsCount" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerHeartbeat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarDay_gregorianDate_key" ON "CalendarDay"("gregorianDate");

-- CreateIndex
CREATE INDEX "CalendarDay_gregorianYear_gregorianMonth_idx" ON "CalendarDay"("gregorianYear", "gregorianMonth");

-- CreateIndex
CREATE INDEX "CalendarDay_hijriYear_hijriMonth_hijriDay_idx" ON "CalendarDay"("hijriYear", "hijriMonth", "hijriDay");

-- CreateIndex
CREATE UNIQUE INDEX "CalendarOverride_gregorianDate_key" ON "CalendarOverride"("gregorianDate");

-- CreateIndex
CREATE INDEX "CalendarOverride_hijriYear_hijriMonth_hijriDay_idx" ON "CalendarOverride"("hijriYear", "hijriMonth", "hijriDay");

-- CreateIndex
CREATE UNIQUE INDEX "Event_slug_key" ON "Event"("slug");

-- CreateIndex
CREATE INDEX "Event_enabled_calendarType_idx" ON "Event"("enabled", "calendarType");

-- CreateIndex
CREATE INDEX "Event_recurrenceType_idx" ON "Event"("recurrenceType");

-- CreateIndex
CREATE INDEX "EventContent_contentId_idx" ON "EventContent"("contentId");

-- CreateIndex
CREATE UNIQUE INDEX "EventContent_eventId_contentId_key" ON "EventContent"("eventId", "contentId");

-- CreateIndex
CREATE INDEX "Content_status_contentType_idx" ON "Content"("status", "contentType");

-- CreateIndex
CREATE INDEX "Content_lastDeliveredAt_idx" ON "Content"("lastDeliveredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_name_key" ON "Tag"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_slug_key" ON "Tag"("slug");

-- CreateIndex
CREATE INDEX "ContentTag_tagId_idx" ON "ContentTag"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscriber_telegramChatId_key" ON "Subscriber"("telegramChatId");

-- CreateIndex
CREATE INDEX "Subscriber_isActive_idx" ON "Subscriber"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "MessageTemplate_key_key" ON "MessageTemplate"("key");

-- CreateIndex
CREATE INDEX "Schedule_enabled_timeOfDay_idx" ON "Schedule"("enabled", "timeOfDay");

-- CreateIndex
CREATE UNIQUE INDEX "EventOccurrence_occurrenceKey_key" ON "EventOccurrence"("occurrenceKey");

-- CreateIndex
CREATE INDEX "EventOccurrence_occurrenceDate_status_idx" ON "EventOccurrence"("occurrenceDate", "status");

-- CreateIndex
CREATE INDEX "Broadcast_status_scheduledFor_idx" ON "Broadcast"("status", "scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "MessageJob_idempotencyKey_key" ON "MessageJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MessageJob_status_scheduledFor_nextRetryAt_idx" ON "MessageJob"("status", "scheduledFor", "nextRetryAt");

-- CreateIndex
CREATE INDEX "MessageJob_lockedAt_idx" ON "MessageJob"("lockedAt");

-- CreateIndex
CREATE INDEX "MessageJob_broadcastId_status_idx" ON "MessageJob"("broadcastId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryLog_deliveryKey_key" ON "DeliveryLog"("deliveryKey");

-- CreateIndex
CREATE INDEX "DeliveryLog_deliveredAt_status_idx" ON "DeliveryLog"("deliveredAt", "status");

-- CreateIndex
CREATE INDEX "DeliveryLog_subscriberId_idx" ON "DeliveryLog"("subscriberId");

-- CreateIndex
CREATE INDEX "DeliveryLog_broadcastId_idx" ON "DeliveryLog"("broadcastId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkerHeartbeat_workerId_key" ON "WorkerHeartbeat"("workerId");

-- CreateIndex
CREATE INDEX "WorkerHeartbeat_lastBeatAt_idx" ON "WorkerHeartbeat"("lastBeatAt");

-- AddForeignKey
ALTER TABLE "EventContent" ADD CONSTRAINT "EventContent_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventContent" ADD CONSTRAINT "EventContent_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentTag" ADD CONSTRAINT "ContentTag_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentTag" ADD CONSTRAINT "ContentTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOccurrence" ADD CONSTRAINT "EventOccurrence_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOccurrence" ADD CONSTRAINT "EventOccurrence_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventOccurrence" ADD CONSTRAINT "EventOccurrence_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Broadcast" ADD CONSTRAINT "Broadcast_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageJob" ADD CONSTRAINT "MessageJob_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageJob" ADD CONSTRAINT "MessageJob_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "Broadcast"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageJob" ADD CONSTRAINT "MessageJob_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "Subscriber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLog" ADD CONSTRAINT "DeliveryLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "MessageJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLog" ADD CONSTRAINT "DeliveryLog_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "Subscriber"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLog" ADD CONSTRAINT "DeliveryLog_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLog" ADD CONSTRAINT "DeliveryLog_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "Broadcast"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLog" ADD CONSTRAINT "DeliveryLog_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE SET NULL ON UPDATE CASCADE;
