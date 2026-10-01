-- AI-05: lifecycle columns for AI rows of SpeakingAssessment (all nullable or
-- defaulted, so existing SELF rows are untouched).
ALTER TABLE "SpeakingAssessment" ADD COLUMN "status" "AiResultStatus",
ADD COLUMN "aiKey" TEXT,
ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "provider" TEXT,
ADD COLUMN "errorCode" TEXT,
ADD COLUMN "errorMessage" TEXT,
ADD COLUMN "startedAt" TIMESTAMPTZ(3),
ADD COLUMN "completedAt" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingAssessment_aiKey_key" ON "SpeakingAssessment"("aiKey");
