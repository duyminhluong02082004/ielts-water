-- ADM-02: content visibility. Additive only: one new enum value on each content status enum and one new table.

-- AlterEnum
ALTER TYPE "ListeningContentStatus" ADD VALUE 'HIDDEN';

-- AlterEnum
ALTER TYPE "WritingContentStatus" ADD VALUE 'HIDDEN';

-- AlterEnum
ALTER TYPE "SpeakingContentStatus" ADD VALUE 'HIDDEN';

-- CreateTable
CREATE TABLE "ContentVisibility" (
    "id" UUID NOT NULL,
    "skill" "Skill" NOT NULL,
    "contentId" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    "updatedById" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentVisibility_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContentVisibility_skill_contentId_key" ON "ContentVisibility"("skill", "contentId");

-- AddForeignKey
ALTER TABLE "ContentVisibility" ADD CONSTRAINT "ContentVisibility_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
