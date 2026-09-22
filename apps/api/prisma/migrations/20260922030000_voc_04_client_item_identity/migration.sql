-- VOC-04 §2 (decided 2026-09-21, implemented 2026-09-22): a learner's own
-- SavedVocabularyItem row must never auto-merge onto another just because
-- both point at the same shared VocabularyItem. The identity for THIS row
-- becomes clientItemId, supplied by the caller; a caller that does not
-- supply one (every existing BE-03 call) is backfilled with vocabularyItemId
-- at the application layer, which is the identity this row already had, so
-- nothing about shipped behaviour changes for it.
--
-- VocabularyItem.normalizedTerm keeps its own unique index untouched — that
-- was never the identity in question. It stays a shared lexical grouping.

-- DropIndex
DROP INDEX "SavedVocabularyItem_userId_vocabularyItemId_key";

-- AlterTable
ALTER TABLE "SavedVocabularyItem" ADD COLUMN     "clientItemId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "SavedVocabularyItem_userId_clientItemId_key" ON "SavedVocabularyItem"("userId", "clientItemId");

-- CreateIndex
CREATE INDEX "SavedVocabularyItem_userId_vocabularyItemId_idx" ON "SavedVocabularyItem"("userId", "vocabularyItemId");
