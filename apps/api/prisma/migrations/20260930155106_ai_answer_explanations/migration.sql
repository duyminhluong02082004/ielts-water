-- CreateEnum
CREATE TYPE "AiResultStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'INSUFFICIENT_EVIDENCE', 'FAILED');

-- CreateTable
CREATE TABLE "AnswerExplanation" (
    "id" UUID NOT NULL,
    "skill" "Skill" NOT NULL,
    "contentSlug" TEXT NOT NULL,
    "questionNumber" INTEGER NOT NULL,
    "answerKey" TEXT NOT NULL,
    "contentVersion" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "status" "AiResultStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider" TEXT,
    "model" TEXT,
    "result" JSONB,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "requestedById" UUID,
    "startedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AnswerExplanation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnswerExplanation_status_idx" ON "AnswerExplanation"("status");

-- CreateIndex
CREATE INDEX "AnswerExplanation_requestedById_createdAt_idx" ON "AnswerExplanation"("requestedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnswerExplanation_skill_contentSlug_questionNumber_answerKe_key" ON "AnswerExplanation"("skill", "contentSlug", "questionNumber", "answerKey", "contentVersion", "promptVersion");

-- AddForeignKey
ALTER TABLE "AnswerExplanation" ADD CONSTRAINT "AnswerExplanation_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
