-- WRT-10: AI rewrites of single essay sentences at higher bands. Additive only.
CREATE TABLE "WritingSentenceUpgrade" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sentenceIndex" INTEGER NOT NULL,
    "sentenceHash" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "targetBands" DOUBLE PRECISION[],
    "status" "AiResultStatus" NOT NULL DEFAULT 'PENDING',
    "result" JSONB,
    "errorCode" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "startedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WritingSentenceUpgrade_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WritingSentenceUpgrade_attemptId_sentenceIndex_promptVersio_key" ON "WritingSentenceUpgrade"("attemptId", "sentenceIndex", "promptVersion");

CREATE INDEX "WritingSentenceUpgrade_userId_createdAt_idx" ON "WritingSentenceUpgrade"("userId", "createdAt");

ALTER TABLE "WritingSentenceUpgrade" ADD CONSTRAINT "WritingSentenceUpgrade_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WritingSentenceUpgrade" ADD CONSTRAINT "WritingSentenceUpgrade_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
