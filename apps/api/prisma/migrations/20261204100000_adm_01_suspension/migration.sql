-- ADM-01: account suspension and two reasons for reporting a person.
-- Additive only: three nullable columns on "User" (every existing row stays "not suspended") and two new enum values.
-- AlterEnum
ALTER TYPE "ReportReason" ADD VALUE 'SCAM';
ALTER TYPE "ReportReason" ADD VALUE 'IMPERSONATION';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "suspendedAt" TIMESTAMPTZ(3),
ADD COLUMN     "suspendedById" UUID,
ADD COLUMN     "suspendedReason" TEXT;
