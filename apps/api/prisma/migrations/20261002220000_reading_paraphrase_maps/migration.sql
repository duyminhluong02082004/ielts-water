-- RD-23: AI paraphrase maps of Reading questions, shared by all learners. Additive only.
-- CreateTable
CREATE TABLE "ReadingParaphraseMap" (
    "id" UUID NOT NULL,
    "contentSlug" TEXT NOT NULL,
    "questionId" INTEGER NOT NULL,
    "contentVersion" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "status" "AiResultStatus" NOT NULL DEFAULT 'PENDING',
    "result" JSONB,
    "errorCode" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "requestedById" UUID,
    "startedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ReadingParaphraseMap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReadingParaphraseMap_requestedById_createdAt_idx" ON "ReadingParaphraseMap"("requestedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingParaphraseMap_contentSlug_questionId_contentVersion__key" ON "ReadingParaphraseMap"("contentSlug", "questionId", "contentVersion", "promptVersion");

-- AddForeignKey
ALTER TABLE "ReadingParaphraseMap" ADD CONSTRAINT "ReadingParaphraseMap_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

