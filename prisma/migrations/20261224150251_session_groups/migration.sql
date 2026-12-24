-- CreateEnum
CREATE TYPE "SessionGroupMode" AS ENUM ('SINGLE', 'FLEXIBLE');

-- AlterTable
ALTER TABLE "ScheduleSlot" ADD COLUMN     "sessionGroupId" TEXT,
ADD COLUMN     "templateId" TEXT;

-- CreateTable
CREATE TABLE "SessionGroup" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "mode" "SessionGroupMode" NOT NULL,
    "format" "BookingFormat" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "entries" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionGroup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SessionGroup_businessId_startsAt_idx" ON "SessionGroup"("businessId", "startsAt");

-- CreateIndex
CREATE INDEX "ScheduleSlot_templateId_idx" ON "ScheduleSlot"("templateId");

-- CreateIndex
CREATE INDEX "ScheduleSlot_sessionGroupId_idx" ON "ScheduleSlot"("sessionGroupId");

-- AddForeignKey
ALTER TABLE "SessionGroup" ADD CONSTRAINT "SessionGroup_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleSlot" ADD CONSTRAINT "ScheduleSlot_sessionGroupId_fkey" FOREIGN KEY ("sessionGroupId") REFERENCES "SessionGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
