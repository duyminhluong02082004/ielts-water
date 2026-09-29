-- CreateEnum
CREATE TYPE "WritingContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "WritingTask" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "task" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "variant" TEXT,
    "topic" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "estimatedBand" TEXT NOT NULL,
    "promptText" TEXT NOT NULL,
    "instruction" TEXT NOT NULL,
    "minimumWords" INTEGER NOT NULL,
    "recommendedMinutes" INTEGER NOT NULL,
    "chart" JSONB,
    "requirements" TEXT[],
    "outline" TEXT[],
    "keyIdeas" TEXT[],
    "keyFeatures" TEXT[],
    "status" "WritingContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "origin" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "sourceTitle" TEXT,
    "sourceUrl" TEXT,
    "licence" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WritingTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WritingTask_slug_key" ON "WritingTask"("slug");

-- CreateIndex
CREATE INDEX "WritingTask_task_idx" ON "WritingTask"("task");

-- CreateIndex
CREATE INDEX "WritingTask_topic_idx" ON "WritingTask"("topic");

-- CreateIndex
CREATE INDEX "WritingTask_difficulty_idx" ON "WritingTask"("difficulty");
