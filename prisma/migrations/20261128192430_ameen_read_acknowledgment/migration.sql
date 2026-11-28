-- AlterTable
ALTER TABLE "Broadcast" ADD COLUMN     "readCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "EventOccurrence" ADD COLUMN     "readCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "MessageAcknowledgment" (
    "id" TEXT NOT NULL,
    "ackKey" TEXT NOT NULL,
    "broadcastId" TEXT,
    "occurrenceId" TEXT,
    "subscriberId" TEXT,
    "telegramChatId" TEXT NOT NULL,
    "actionLabel" TEXT NOT NULL DEFAULT 'AMEEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageAcknowledgment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MessageAcknowledgment_ackKey_key" ON "MessageAcknowledgment"("ackKey");

-- CreateIndex
CREATE INDEX "MessageAcknowledgment_broadcastId_idx" ON "MessageAcknowledgment"("broadcastId");

-- CreateIndex
CREATE INDEX "MessageAcknowledgment_occurrenceId_idx" ON "MessageAcknowledgment"("occurrenceId");

-- AddForeignKey
ALTER TABLE "MessageAcknowledgment" ADD CONSTRAINT "MessageAcknowledgment_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "Broadcast"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageAcknowledgment" ADD CONSTRAINT "MessageAcknowledgment_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "EventOccurrence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageAcknowledgment" ADD CONSTRAINT "MessageAcknowledgment_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "Subscriber"("id") ON DELETE SET NULL ON UPDATE CASCADE;
