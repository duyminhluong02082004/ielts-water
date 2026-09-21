-- ACC-08: the reversible half of leaving.
--
-- Deletion has no column here on purpose — it removes the row and relies on
-- BE-02 §2.8's cascade, because a "deleted" flag that leaves the data in place
-- is a product telling a learner it forgot something it still has.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deactivatedAt" TIMESTAMPTZ(3);
