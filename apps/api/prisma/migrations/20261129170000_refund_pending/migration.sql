-- PAY-03: a refund that has to happen but has not yet (provider refund after a late payment or a cancellation) is
-- flagged on the order, so a crash or a provider error leaves it visible and retried, and the earning is not released.
-- Additive: one nullable column.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "refundPendingAt" TIMESTAMPTZ(3);
