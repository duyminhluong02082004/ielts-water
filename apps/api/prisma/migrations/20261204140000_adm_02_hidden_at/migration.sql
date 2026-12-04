-- ADM-02: when content was taken down. Additive: nullable columns, no backfill (rows already hidden get no grace window).
ALTER TABLE "ListeningTest" ADD COLUMN "hiddenAt" TIMESTAMPTZ(3);
ALTER TABLE "WritingTask" ADD COLUMN "hiddenAt" TIMESTAMPTZ(3);
ALTER TABLE "SpeakingTopic" ADD COLUMN "hiddenAt" TIMESTAMPTZ(3);
ALTER TABLE "SpeakingMockTest" ADD COLUMN "hiddenAt" TIMESTAMPTZ(3);
ALTER TABLE "ContentVisibility" ADD COLUMN "hiddenAt" TIMESTAMPTZ(3);
