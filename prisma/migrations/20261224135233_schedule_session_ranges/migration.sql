-- DropIndex
DROP INDEX "ScheduleTemplate_businessId_weekday_idx";

-- DropIndex
DROP INDEX "ScheduleTemplate_businessId_weekday_startTime_key";

-- AlterTable
ALTER TABLE "ScheduleTemplate" ADD COLUMN     "validFrom" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "validTo" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "ScheduleTemplate_businessId_weekday_startTime_idx" ON "ScheduleTemplate"("businessId", "weekday", "startTime");
