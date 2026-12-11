import { EntitlementService } from "../../src/premium/entitlement.service";
import type { Tier } from "../../src/premium/premium.config";

/** PREM-01: a real EntitlementService over a stub user lookup, so tests that build a service by hand get the real caps of a tier. */
export function entitlementsFor(tier: Tier = "PREMIUM", role?: string): EntitlementService {
  const user = {
    role: role ?? (tier === "STAFF" ? "ADMIN" : "LEARNER"),
    premiumGrants: tier === "PREMIUM" ? [{ endsAt: new Date(Date.now() + 10 * 86_400_000) }] : [],
  };
  return new EntitlementService({ user: { findUnique: async () => user } } as never);
}
