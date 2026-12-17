-- ACC-10: record agreement to the Terms and Privacy Policy at sign-up. Additive, nullable, no backfill.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsVersion" TEXT;
