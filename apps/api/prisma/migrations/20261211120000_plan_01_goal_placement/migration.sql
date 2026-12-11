-- PLAN-01: learner goal and the entry (placement) test baseline.
CREATE TABLE "LearnerGoal" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "targetBand" DECIMAL(2,1) NOT NULL,
    "examDate" DATE,
    "weeklyHours" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LearnerGoal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlacementResult" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "takenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readingLessonSlug" TEXT NOT NULL,
    "readingCorrect" INTEGER NOT NULL,
    "readingTotal" INTEGER NOT NULL,
    "readingBand" DECIMAL(2,1) NOT NULL,
    "listeningLessonSlug" TEXT NOT NULL,
    "listeningSectionNumber" INTEGER NOT NULL,
    "listeningCorrect" INTEGER NOT NULL,
    "listeningTotal" INTEGER NOT NULL,
    "listeningBand" DECIMAL(2,1) NOT NULL,
    "overallBand" DECIMAL(2,1) NOT NULL,
    "answers" JSONB NOT NULL,
    "durationSeconds" INTEGER,

    CONSTRAINT "PlacementResult_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LearnerGoal_userId_key" ON "LearnerGoal"("userId");

CREATE INDEX "PlacementResult_userId_takenAt_idx" ON "PlacementResult"("userId", "takenAt" DESC);

ALTER TABLE "LearnerGoal" ADD CONSTRAINT "LearnerGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PlacementResult" ADD CONSTRAINT "PlacementResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
