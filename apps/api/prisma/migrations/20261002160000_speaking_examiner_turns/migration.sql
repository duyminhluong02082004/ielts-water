-- AI-05: follow-up questions asked by the AI examiner. Additive only.
CREATE TABLE "SpeakingExaminerTurn" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "parentKey" TEXT NOT NULL,
    "part" INTEGER NOT NULL,
    "questionText" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "model" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpeakingExaminerTurn_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SpeakingExaminerTurn_attemptId_key_key" ON "SpeakingExaminerTurn"("attemptId", "key");

ALTER TABLE "SpeakingExaminerTurn" ADD CONSTRAINT "SpeakingExaminerTurn_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
