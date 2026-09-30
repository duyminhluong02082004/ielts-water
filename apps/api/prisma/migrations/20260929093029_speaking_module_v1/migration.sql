-- CreateEnum
CREATE TYPE "SpeakingContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SpeakingQuestionType" AS ENUM ('SHORT_ANSWER', 'CUE_CARD', 'DISCUSSION');

-- CreateEnum
CREATE TYPE "SpeakingAssessor" AS ENUM ('SELF', 'AI');

-- CreateTable
CREATE TABLE "SpeakingTopic" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "part" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "estimatedBand" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "relatedTopicSlug" TEXT,
    "usefulExpressions" TEXT[],
    "status" "SpeakingContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "origin" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "sourceTitle" TEXT,
    "sourceUrl" TEXT,
    "licence" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SpeakingTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingQuestion" (
    "id" UUID NOT NULL,
    "topicId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "part" INTEGER NOT NULL,
    "questionType" "SpeakingQuestionType" NOT NULL,
    "questionText" TEXT NOT NULL,
    "cueCardPoints" TEXT[],
    "cueCardClosing" TEXT,
    "followUpQuestions" TEXT[],
    "discussionFocus" TEXT,
    "difficulty" TEXT NOT NULL,
    "estimatedBand" TEXT NOT NULL,
    "recommendedSeconds" INTEGER NOT NULL,
    "preparationSeconds" INTEGER,
    "sampleAnswer" JSONB NOT NULL,

    CONSTRAINT "SpeakingQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingVocabulary" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "word" TEXT NOT NULL,
    "ipa" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "example" TEXT NOT NULL,
    "partOfSpeech" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,

    CONSTRAINT "SpeakingVocabulary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingMockTest" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "estimatedBand" TEXT NOT NULL,
    "part1TopicSlugs" TEXT[],
    "part2TopicSlug" TEXT NOT NULL,
    "part3TopicSlug" TEXT NOT NULL,
    "status" "SpeakingContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "origin" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "sourceTitle" TEXT,
    "sourceUrl" TEXT,
    "licence" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SpeakingMockTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingRecording" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "questionKey" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpeakingRecording_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeakingAssessment" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "recordingId" UUID,
    "assessor" "SpeakingAssessor" NOT NULL,
    "selfRatings" JSONB,
    "notes" TEXT,
    "fluencyCoherence" DOUBLE PRECISION,
    "lexicalResource" DOUBLE PRECISION,
    "grammaticalRange" DOUBLE PRECISION,
    "pronunciation" DOUBLE PRECISION,
    "overallBand" DOUBLE PRECISION,
    "feedback" JSONB,
    "modelVersion" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SpeakingAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingTopic_slug_key" ON "SpeakingTopic"("slug");

-- CreateIndex
CREATE INDEX "SpeakingTopic_part_idx" ON "SpeakingTopic"("part");

-- CreateIndex
CREATE INDEX "SpeakingTopic_category_idx" ON "SpeakingTopic"("category");

-- CreateIndex
CREATE INDEX "SpeakingTopic_difficulty_idx" ON "SpeakingTopic"("difficulty");

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingQuestion_key_key" ON "SpeakingQuestion"("key");

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingQuestion_topicId_order_key" ON "SpeakingQuestion"("topicId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingVocabulary_questionId_word_key" ON "SpeakingVocabulary"("questionId", "word");

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingMockTest_slug_key" ON "SpeakingMockTest"("slug");

-- CreateIndex
CREATE INDEX "SpeakingRecording_userId_createdAt_idx" ON "SpeakingRecording"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "SpeakingRecording_attemptId_questionKey_key" ON "SpeakingRecording"("attemptId", "questionKey");

-- CreateIndex
CREATE INDEX "SpeakingAssessment_attemptId_idx" ON "SpeakingAssessment"("attemptId");

-- CreateIndex
CREATE INDEX "SpeakingAssessment_userId_idx" ON "SpeakingAssessment"("userId");

-- AddForeignKey
ALTER TABLE "SpeakingQuestion" ADD CONSTRAINT "SpeakingQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "SpeakingTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingVocabulary" ADD CONSTRAINT "SpeakingVocabulary_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "SpeakingQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingRecording" ADD CONSTRAINT "SpeakingRecording_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingRecording" ADD CONSTRAINT "SpeakingRecording_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingAssessment" ADD CONSTRAINT "SpeakingAssessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeakingAssessment" ADD CONSTRAINT "SpeakingAssessment_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
