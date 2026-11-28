-- AlterTable
ALTER TABLE "Broadcast" ADD COLUMN     "audioPerformer" TEXT,
ADD COLUMN     "audioTitle" TEXT;

-- AlterTable
ALTER TABLE "Content" ADD COLUMN     "audioPerformer" TEXT,
ADD COLUMN     "audioTitle" TEXT;

-- AlterTable
ALTER TABLE "MessageJob" ADD COLUMN     "audioPerformer" TEXT,
ADD COLUMN     "audioTitle" TEXT;
