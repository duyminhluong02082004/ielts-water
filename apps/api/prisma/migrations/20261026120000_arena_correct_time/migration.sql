-- ARN-01: the tie-break between players with as many right answers is the
-- time spent on them. Additive: one column with a default; existing rows get 0.
ALTER TABLE "ArenaParticipant" ADD COLUMN "correctMs" INTEGER NOT NULL DEFAULT 0;
