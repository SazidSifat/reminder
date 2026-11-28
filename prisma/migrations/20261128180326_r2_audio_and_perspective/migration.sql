-- CreateEnum
CREATE TYPE "AudioCategory" AS ENUM ('SURAH', 'TILAWAT', 'DUA', 'REMINDER', 'OTHER');

-- CreateEnum
CREATE TYPE "AudioStorageProvider" AS ENUM ('LOCAL', 'R2');

-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN     "aiRecommendationEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "aiWishesEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dailyPerspectiveEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "AudioAsset" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "performer" TEXT,
    "category" "AudioCategory" NOT NULL DEFAULT 'TILAWAT',
    "storageProvider" "AudioStorageProvider" NOT NULL DEFAULT 'LOCAL',
    "storageKey" TEXT NOT NULL,
    "audioUrl" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "surahNumber" INTEGER,
    "ayatRange" TEXT,
    "description" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'APPROVED',
    "lastDeliveredAt" TIMESTAMP(3),
    "deliveryCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AudioAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AudioAsset_storageKey_key" ON "AudioAsset"("storageKey");

-- CreateIndex
CREATE INDEX "AudioAsset_status_category_idx" ON "AudioAsset"("status", "category");

-- CreateIndex
CREATE INDEX "AudioAsset_lastDeliveredAt_idx" ON "AudioAsset"("lastDeliveredAt");
