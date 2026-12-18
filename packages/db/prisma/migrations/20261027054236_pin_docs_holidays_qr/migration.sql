-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" UUID,
ADD COLUMN     "status" "DocumentStatus" NOT NULL DEFAULT 'APPROVED';

-- AlterTable
ALTER TABLE "holidays" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'FESTIVAL';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pinEnc" TEXT;

-- CreateTable
CREATE TABLE "login_qr_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_qr_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "login_qr_tokens_tokenHash_key" ON "login_qr_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "login_qr_tokens_userId_idx" ON "login_qr_tokens"("userId");

-- AddForeignKey
ALTER TABLE "login_qr_tokens" ADD CONSTRAINT "login_qr_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
