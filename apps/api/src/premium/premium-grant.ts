import type { TransactionClient } from "../generated/prisma/internal/prismaNamespace";
import { extendPeriod } from "./entitlement.rules";

/**
 * PREM-01 — writes one Premium grant inside the caller's payment transaction.
 *
 * The learner's row is locked first (SELECT ... FOR UPDATE), so two payments for the same learner that commit at the
 * same time are applied one after the other and get consecutive, non-overlapping periods. A second grant for the
 * same order fails on PremiumGrant.orderId (unique): the whole payment transaction rolls back (P2002 = duplicate).
 * A plain function, not a Nest provider, so PaymentsService needs no module cycle with the premium module.
 */
export async function grantPremiumInTransaction(tx: TransactionClient, userId: string, orderId: string, days: number, now: Date): Promise<{ startsAt: Date; endsAt: Date }> {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
  const latest = await tx.premiumGrant.findFirst({ where: { userId }, orderBy: { endsAt: "desc" }, select: { endsAt: true } });
  const period = extendPeriod(now, latest?.endsAt ?? null, days);
  await tx.premiumGrant.create({ data: { userId, orderId, days, startsAt: period.startsAt, endsAt: period.endsAt } });
  return period;
}
