-- BE-04: an opaque client-minted reference for reconciliation, and a draft
-- version for optimistic concurrency.
--
-- The unique index is partial by nature rather than by clause: Postgres treats
-- NULLs as distinct, so attempts created without a clientRef (BE-03's
-- behaviour, still supported) are unaffected by it.

-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN     "clientRef" TEXT,
ADD COLUMN     "draftVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Attempt_userId_clientRef_key" ON "Attempt"("userId", "clientRef");
