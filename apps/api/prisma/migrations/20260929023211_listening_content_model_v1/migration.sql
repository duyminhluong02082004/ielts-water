-- CreateEnum
CREATE TYPE "ListeningQuestionType" AS ENUM ('MULTIPLE_CHOICE', 'FORM_COMPLETION', 'NOTE_COMPLETION', 'TABLE_COMPLETION', 'SENTENCE_COMPLETION', 'SUMMARY_COMPLETION', 'MATCHING', 'MAP_LABELLING');

-- CreateEnum
CREATE TYPE "ListeningContentStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateTable
CREATE TABLE "ListeningTest" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "topic" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "estimatedBand" DOUBLE PRECISION,
    "durationMinutes" INTEGER NOT NULL,
    "status" "ListeningContentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sourceType" TEXT NOT NULL DEFAULT 'original',
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ListeningTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListeningSection" (
    "id" UUID NOT NULL,
    "testId" UUID NOT NULL,
    "sectionNumber" INTEGER NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "audioUrl" TEXT,
    "script" JSONB NOT NULL,

    CONSTRAINT "ListeningSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListeningTranscriptSegment" (
    "id" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "order" INTEGER NOT NULL,
    "speaker" TEXT,
    "text" TEXT NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ListeningTranscriptSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListeningQuestion" (
    "id" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "questionNumber" INTEGER NOT NULL,
    "questionType" "ListeningQuestionType" NOT NULL,
    "questionText" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "correctAnswer" TEXT NOT NULL,
    "acceptedAnswers" TEXT[],
    "explanation" TEXT NOT NULL,
    "difficulty" TEXT,
    "skill" TEXT,
    "keywords" TEXT[],

    CONSTRAINT "ListeningQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListeningVocabularyEntry" (
    "id" UUID NOT NULL,
    "testId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "ipa" TEXT,
    "meaning" TEXT NOT NULL,
    "example" TEXT,
    "audioUrl" TEXT,
    "timestampSeconds" DOUBLE PRECISION,
    "sectionId" UUID,

    CONSTRAINT "ListeningVocabularyEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListeningTest_slug_key" ON "ListeningTest"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningSection_testId_sectionNumber_key" ON "ListeningSection"("testId", "sectionNumber");

-- CreateIndex
CREATE INDEX "ListeningTranscriptSegment_sectionId_order_idx" ON "ListeningTranscriptSegment"("sectionId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningQuestion_sectionId_questionNumber_key" ON "ListeningQuestion"("sectionId", "questionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningVocabularyEntry_testId_slug_key" ON "ListeningVocabularyEntry"("testId", "slug");

-- AddForeignKey
ALTER TABLE "ListeningSection" ADD CONSTRAINT "ListeningSection_testId_fkey" FOREIGN KEY ("testId") REFERENCES "ListeningTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningTranscriptSegment" ADD CONSTRAINT "ListeningTranscriptSegment_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ListeningSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningQuestion" ADD CONSTRAINT "ListeningQuestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ListeningSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListeningVocabularyEntry" ADD CONSTRAINT "ListeningVocabularyEntry_testId_fkey" FOREIGN KEY ("testId") REFERENCES "ListeningTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
