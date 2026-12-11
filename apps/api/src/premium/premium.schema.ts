import { z } from "zod";
import type { AiFeature, Tier } from "./premium.config";

/** Wire types for /api/v1/premium (PREM-01). No order, user, grant or provider ids anywhere in a response. */

export const CheckoutBodySchema = z.object({ plan: z.literal("PREMIUM_30D").optional() }).strict();
export type CheckoutBody = z.infer<typeof CheckoutBodySchema>;

export type CapsTable = Record<AiFeature, number>;

export type PlansResource = {
  plan: { code: string; priceVnd: number; days: number };
  purchasable: boolean;
  caps: { free: CapsTable; premium: CapsTable };
};

export type PremiumMeResource = {
  tier: Tier;
  /** ISO time; only while Premium is running. */
  premiumUntil: string | null;
  caps: CapsTable;
  canPurchase: boolean;
  /** A payment link that was opened and can still be paid. */
  pendingCheckout: { expiresAt: string } | null;
};

export type CheckoutResource = { redirectUrl: string; amountVnd: number; days: number; expiresAt: string };
