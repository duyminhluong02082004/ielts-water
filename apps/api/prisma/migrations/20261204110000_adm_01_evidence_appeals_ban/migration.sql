-- ADM-01 (part 2): report evidence, suspension appeals, the 30-day clock and permanent bans.
-- Additive only: new nullable / defaulted columns, one new table, one new enum. Nothing existing is rewritten.

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "bannedAt" TIMESTAMPTZ(3),
ADD COLUMN     "suspensionContactedAt" TIMESTAMPTZ(3),
ADD COLUMN     "suspensionReminderSentAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "evidenceImageKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "evidenceRefs" JSONB,
ADD COLUMN     "hasEvidence" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SuspensionAppeal" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT NOT NULL,
    "imageKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suspendedAt" TIMESTAMPTZ(3) NOT NULL,
    "decidedById" UUID,
    "decisionReason" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SuspensionAppeal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SuspensionAppeal_status_createdAt_idx" ON "SuspensionAppeal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SuspensionAppeal_userId_createdAt_idx" ON "SuspensionAppeal"("userId", "createdAt");

-- One open appeal per person, enforced by the database (Prisma cannot express a partial index).
CREATE UNIQUE INDEX "SuspensionAppeal_one_pending_per_user" ON "SuspensionAppeal"("userId") WHERE "status" = 'PENDING';

-- The overdue-suspension sweep and the "suspended" counts look at this.
CREATE INDEX "User_suspendedAt_idx" ON "User"("suspendedAt") WHERE "suspendedAt" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "SuspensionAppeal" ADD CONSTRAINT "SuspensionAppeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
