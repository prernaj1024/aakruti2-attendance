-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('PENDING', 'APPROVED', 'REVOKED');

-- CreateEnum
CREATE TYPE "CheckSource" AS ENUM ('STAFF', 'ADMIN', 'AUTO');

-- AlterTable
ALTER TABLE "workplaces" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "maxGpsAccuracyMeters" INTEGER NOT NULL DEFAULT 150,
ADD COLUMN     "radiusMeters" INTEGER NOT NULL DEFAULT 100;

-- CreateTable
CREATE TABLE "schedule_settings" (
    "id" UUID NOT NULL,
    "workplaceId" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "shiftStart" TEXT NOT NULL DEFAULT '09:00',
    "shiftEnd" TEXT NOT NULL DEFAULT '18:00',
    "lateGraceMinutes" INTEGER NOT NULL DEFAULT 30,
    "earliestCheckIn" TEXT NOT NULL DEFAULT '08:00',
    "halfDayLine" TEXT NOT NULL DEFAULT '13:00',
    "autoCheckoutAt" TEXT NOT NULL DEFAULT '18:20',
    "nightStart" TEXT NOT NULL DEFAULT '19:00',
    "dayCutoff" TEXT NOT NULL DEFAULT '02:00',
    "breaks" JSONB NOT NULL,
    "nightPayTiers" JSONB NOT NULL,
    "weeklyOff" INTEGER[] DEFAULT ARRAY[0]::INTEGER[],
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "deviceKey" TEXT NOT NULL,
    "label" TEXT,
    "status" "DeviceStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "approvedById" UUID,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "workplaceId" UUID NOT NULL,
    "workDate" DATE NOT NULL,
    "checkInAt" TIMESTAMP(3) NOT NULL,
    "checkInSource" "CheckSource" NOT NULL,
    "checkInLat" DOUBLE PRECISION,
    "checkInLng" DOUBLE PRECISION,
    "checkInAccuracy" DOUBLE PRECISION,
    "checkInDistance" DOUBLE PRECISION,
    "checkInDeviceId" UUID,
    "checkInQrWindow" INTEGER,
    "checkOutAt" TIMESTAMP(3),
    "checkOutSource" "CheckSource",
    "checkOutLat" DOUBLE PRECISION,
    "checkOutLng" DOUBLE PRECISION,
    "checkOutAccuracy" DOUBLE PRECISION,
    "checkOutDistance" DOUBLE PRECISION,
    "checkOutDeviceId" UUID,
    "checkOutQrWindow" INTEGER,
    "nightShift" BOOLEAN NOT NULL DEFAULT false,
    "nightShiftSetBy" "CheckSource",
    "nightPayPaise" INTEGER NOT NULL DEFAULT 0,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "night_shift_marks" (
    "id" UUID NOT NULL,
    "workplaceId" UUID NOT NULL,
    "workDate" DATE NOT NULL,
    "userId" UUID,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "night_shift_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "schedule_settings_workplaceId_effectiveFrom_key" ON "schedule_settings"("workplaceId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "devices_userId_status_idx" ON "devices"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "devices_userId_deviceKey_key" ON "devices"("userId", "deviceKey");

-- CreateIndex
CREATE INDEX "attendance_sessions_workplaceId_workDate_idx" ON "attendance_sessions"("workplaceId", "workDate");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_userId_workDate_key" ON "attendance_sessions"("userId", "workDate");

-- CreateIndex
CREATE INDEX "night_shift_marks_workplaceId_workDate_idx" ON "night_shift_marks"("workplaceId", "workDate");

-- AddForeignKey
ALTER TABLE "schedule_settings" ADD CONSTRAINT "schedule_settings_workplaceId_fkey" FOREIGN KEY ("workplaceId") REFERENCES "workplaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_workplaceId_fkey" FOREIGN KEY ("workplaceId") REFERENCES "workplaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "night_shift_marks" ADD CONSTRAINT "night_shift_marks_workplaceId_fkey" FOREIGN KEY ("workplaceId") REFERENCES "workplaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "night_shift_marks" ADD CONSTRAINT "night_shift_marks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
