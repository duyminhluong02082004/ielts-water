-- PAY-03: money that arrives and cannot be applied is kept for an admin to resolve. Additive: nullable columns only.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "manualRefundDoneById" UUID;

-- AlterTable
ALTER TABLE "PaymentEvent" ADD COLUMN     "amountVnd" INTEGER,
ADD COLUMN     "resolvedAt" TIMESTAMPTZ(3),
ADD COLUMN     "resolvedById" UUID,
ADD COLUMN     "unappliedReason" TEXT;

-- CreateIndex
CREATE INDEX "PaymentEvent_unappliedReason_resolvedAt_idx" ON "PaymentEvent"("unappliedReason", "resolvedAt");
