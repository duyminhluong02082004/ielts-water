-- ADM-01: when a suspension or ban was last lifted (the automatic lock counts only reports made after it). Additive: one nullable column.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "suspensionLiftedAt" TIMESTAMPTZ(3);
