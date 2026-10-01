-- CreateTable
CREATE TABLE "WritingAssessment" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "taskSlug" TEXT NOT NULL,
    "task" INTEGER NOT NULL,
    "contentVersion" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "wordCount" INTEGER NOT NULL,
    "status" "AiResultStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider" TEXT,
    "model" TEXT,
    "taskBand" DOUBLE PRECISION,
    "coherenceBand" DOUBLE PRECISION,
    "lexicalBand" DOUBLE PRECISION,
    "grammarBand" DOUBLE PRECISION,
    "estimatedBand" DOUBLE PRECISION,
    "result" JSONB,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WritingAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WritingAssessment_userId_createdAt_idx" ON "WritingAssessment"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "WritingAssessment_status_idx" ON "WritingAssessment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "WritingAssessment_attemptId_promptVersion_key" ON "WritingAssessment"("attemptId", "promptVersion");

-- AddForeignKey
ALTER TABLE "WritingAssessment" ADD CONSTRAINT "WritingAssessment_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WritingAssessment" ADD CONSTRAINT "WritingAssessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
