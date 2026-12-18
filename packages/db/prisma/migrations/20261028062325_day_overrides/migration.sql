-- AlterTable
ALTER TABLE "attendance_sessions" ADD COLUMN     "waivedFlags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "correction_requests" ADD COLUMN     "requestFullDay" BOOLEAN NOT NULL DEFAULT false;
