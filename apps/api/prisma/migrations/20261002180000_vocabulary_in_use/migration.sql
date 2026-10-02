-- VOC-11: words from mistakes, and words used in one's own work. Additive
-- only: two enum values and one nullable column.
ALTER TYPE "VocabularySourceKind" ADD VALUE 'MISTAKE_EXPLANATION';
ALTER TYPE "VocabularyReviewMode" ADD VALUE 'PRODUCTION';
ALTER TABLE "VocabularyReviewLog" ADD COLUMN "contextRef" TEXT;
