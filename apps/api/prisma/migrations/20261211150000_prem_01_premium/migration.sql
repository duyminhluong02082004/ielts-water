-- PREM-01: Premium AI tier (sold through payOS) and the AI Coach note cache. Additive: no existing row changes meaning.
-- CreateEnum
CREATE TYPE "OrderProduct" AS ENUM ('TUTOR_LESSON', 'PREMIUM');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "premiumDays" INTEGER,
ADD COLUMN     "product" "OrderProduct" NOT NULL DEFAULT 'TUTOR_LESSON';

-- CreateTable
CREATE TABLE "PremiumGrant" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "days" INTEGER NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PremiumGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiCoachNote" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "weekStart" DATE NOT NULL,
    "inputHash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "guarded" BOOLEAN NOT NULL DEFAULT false,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiCoachNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PremiumGrant_orderId_key" ON "PremiumGrant"("orderId");

-- CreateIndex
CREATE INDEX "PremiumGrant_userId_endsAt_idx" ON "PremiumGrant"("userId", "endsAt");

-- CreateIndex
CREATE INDEX "AiCoachNote_userId_createdAt_idx" ON "AiCoachNote"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiCoachNote_userId_weekStart_inputHash_key" ON "AiCoachNote"("userId", "weekStart", "inputHash");

-- CreateIndex
CREATE INDEX "Order_learnerId_product_status_idx" ON "Order"("learnerId", "product", "status");

-- AddForeignKey
ALTER TABLE "PremiumGrant" ADD CONSTRAINT "PremiumGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiumGrant" ADD CONSTRAINT "PremiumGrant_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCoachNote" ADD CONSTRAINT "AiCoachNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The shape of each product, enforced by the database and not only by the code.
ALTER TABLE "Order" ADD CONSTRAINT "Order_product_shape_check" CHECK (
  ("product" = 'TUTOR_LESSON' AND "premiumDays" IS NULL)
  OR ("product" = 'PREMIUM' AND "premiumDays" > 0 AND "bookingId" IS NULL AND "tutorProfileId" IS NULL AND "tutorEarningVnd" = 0)
);

ALTER TABLE "PremiumGrant" ADD CONSTRAINT "PremiumGrant_days_check" CHECK ("days" > 0);
ALTER TABLE "PremiumGrant" ADD CONSTRAINT "PremiumGrant_period_check" CHECK ("endsAt" > "startsAt");
