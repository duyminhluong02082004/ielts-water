-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'TEACHER', 'ADMIN');

-- CreateEnum
CREATE TYPE "Skill" AS ENUM ('READING', 'LISTENING', 'WRITING', 'SPEAKING');

-- CreateEnum
CREATE TYPE "LearningMode" AS ENUM ('EXAM', 'PRACTICE', 'REVIEW', 'STUDY');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "AttemptResponseType" AS ENUM ('SELECT', 'TEXT', 'CHECKBOX', 'ESSAY', 'AUDIO', 'SPEAKING_TRANSCRIPT');

-- CreateEnum
CREATE TYPE "VocabularyStatus" AS ENUM ('NEW', 'LEARNING', 'KNOWN', 'HIDDEN');

-- CreateEnum
CREATE TYPE "VocabularySourceKind" AS ENUM ('TEACHER_LEXICON', 'MANUAL_SELECTION');

-- CreateEnum
CREATE TYPE "VocabularyReviewMode" AS ENUM ('QUICK_RECALL', 'MULTIPLE_CHOICE', 'MATCHING', 'TYPING', 'CLOZE');

-- CreateEnum
CREATE TYPE "VocabularyReviewResult" AS ENUM ('CORRECT', 'WRONG', 'FORGOT', 'EASY');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'LEARNER',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attempt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "skill" "Skill" NOT NULL,
    "mode" "LearningMode" NOT NULL,
    "status" "AttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "lessonId" TEXT NOT NULL,
    "contentVersion" TEXT,
    "scopeConfig" JSONB,
    "draftState" JSONB,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "timeSpentSeconds" INTEGER,
    "score" INTEGER,
    "maxScore" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttemptResponse" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "responseType" "AttemptResponseType" NOT NULL,
    "questionId" INTEGER,
    "questionNumber" INTEGER,
    "userAnswer" TEXT NOT NULL,
    "correctAnswerSnapshot" TEXT,
    "isCorrect" BOOLEAN,
    "score" INTEGER,
    "maxScore" INTEGER,
    "answeredAt" TIMESTAMPTZ(3),

    CONSTRAINT "AttemptResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VocabularyItem" (
    "id" UUID NOT NULL,
    "term" TEXT NOT NULL,
    "normalizedTerm" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VocabularyItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedVocabularyItem" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "vocabularyItemId" UUID NOT NULL,
    "status" "VocabularyStatus" NOT NULL DEFAULT 'NEW',
    "difficulty" INTEGER NOT NULL DEFAULT 3,
    "userNote" TEXT,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "wrongCount" INTEGER NOT NULL DEFAULT 0,
    "lastReviewedAt" TIMESTAMPTZ(3),
    "nextReviewAt" TIMESTAMPTZ(3),
    "reviewIntervalDays" INTEGER,
    "savedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SavedVocabularyItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VocabularyProvenance" (
    "id" UUID NOT NULL,
    "savedItemId" UUID NOT NULL,
    "skill" "Skill" NOT NULL,
    "sourceKind" "VocabularySourceKind" NOT NULL,
    "lessonId" TEXT NOT NULL,
    "entryId" TEXT,
    "contentVersion" TEXT,
    "payload" JSONB,
    "encounteredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VocabularyProvenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VocabularyReviewLog" (
    "id" UUID NOT NULL,
    "savedItemId" UUID NOT NULL,
    "mode" "VocabularyReviewMode" NOT NULL,
    "result" "VocabularyReviewResult" NOT NULL,
    "reviewedAt" TIMESTAMPTZ(3) NOT NULL,
    "responseTimeMs" INTEGER,

    CONSTRAINT "VocabularyReviewLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Attempt_userId_skill_startedAt_idx" ON "Attempt"("userId", "skill", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "Attempt_userId_status_idx" ON "Attempt"("userId", "status");

-- CreateIndex
CREATE INDEX "AttemptResponse_attemptId_idx" ON "AttemptResponse"("attemptId");

-- CreateIndex
CREATE UNIQUE INDEX "VocabularyItem_normalizedTerm_key" ON "VocabularyItem"("normalizedTerm");

-- CreateIndex
CREATE INDEX "SavedVocabularyItem_userId_nextReviewAt_idx" ON "SavedVocabularyItem"("userId", "nextReviewAt");

-- CreateIndex
CREATE INDEX "SavedVocabularyItem_userId_status_idx" ON "SavedVocabularyItem"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SavedVocabularyItem_userId_vocabularyItemId_key" ON "SavedVocabularyItem"("userId", "vocabularyItemId");

-- CreateIndex
CREATE INDEX "VocabularyProvenance_savedItemId_idx" ON "VocabularyProvenance"("savedItemId");

-- CreateIndex
CREATE INDEX "VocabularyProvenance_lessonId_entryId_idx" ON "VocabularyProvenance"("lessonId", "entryId");

-- CreateIndex
CREATE INDEX "VocabularyReviewLog_savedItemId_reviewedAt_idx" ON "VocabularyReviewLog"("savedItemId", "reviewedAt" DESC);

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptResponse" ADD CONSTRAINT "AttemptResponse_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedVocabularyItem" ADD CONSTRAINT "SavedVocabularyItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedVocabularyItem" ADD CONSTRAINT "SavedVocabularyItem_vocabularyItemId_fkey" FOREIGN KEY ("vocabularyItemId") REFERENCES "VocabularyItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabularyProvenance" ADD CONSTRAINT "VocabularyProvenance_savedItemId_fkey" FOREIGN KEY ("savedItemId") REFERENCES "SavedVocabularyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VocabularyReviewLog" ADD CONSTRAINT "VocabularyReviewLog_savedItemId_fkey" FOREIGN KEY ("savedItemId") REFERENCES "SavedVocabularyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
