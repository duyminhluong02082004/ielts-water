-- PAY-03: bank-transfer payments are refunded by hand. Additive: two nullable columns on Order.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "manualRefundDoneAt" TIMESTAMPTZ(3),
ADD COLUMN     "manualRefundDueAt" TIMESTAMPTZ(3);
