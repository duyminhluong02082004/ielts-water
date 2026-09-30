-- CreateEnum
CREATE TYPE "PronunciationAssessmentStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "PronunciationWordStatus" AS ENUM ('CORRECT', 'NEEDS_IMPROVEMENT', 'INCORRECT');

-- CreateTable
CREATE TABLE "PronunciationAssessment" (
    "id" UUID NOT NULL,
    "recordingId" UUID NOT NULL,
    "status" "PronunciationAssessmentStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider" TEXT,
    "language" TEXT,
    "modelVersion" TEXT,
    "transcript" TEXT,
    "overallScore" DOUBLE PRECISION,
    "accuracyScore" DOUBLE PRECISION,
    "fluencyScore" DOUBLE PRECISION,
    "prosodyScore" DOUBLE PRECISION,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PronunciationAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PronunciationWordResult" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "order" INTEGER NOT NULL,
    "word" TEXT NOT NULL,
    "display" TEXT NOT NULL,
    "pronunciationScore" DOUBLE PRECISION,
    "status" "PronunciationWordStatus" NOT NULL,
    "errorType" TEXT,
    "feedback" TEXT NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,
    "phonemes" JSONB,

    CONSTRAINT "PronunciationWordResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PronunciationAssessment_recordingId_key" ON "PronunciationAssessment"("recordingId");

-- CreateIndex
CREATE INDEX "PronunciationAssessment_status_idx" ON "PronunciationAssessment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PronunciationWordResult_assessmentId_order_key" ON "PronunciationWordResult"("assessmentId", "order");

-- AddForeignKey
ALTER TABLE "PronunciationAssessment" ADD CONSTRAINT "PronunciationAssessment_recordingId_fkey" FOREIGN KEY ("recordingId") REFERENCES "SpeakingRecording"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PronunciationWordResult" ADD CONSTRAINT "PronunciationWordResult_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "PronunciationAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
