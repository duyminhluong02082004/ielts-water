import { ConflictException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { PayosApiError, PaymentsUnavailableError } from "../payments/payment-provider";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { canBuy, capFor } from "./entitlement.rules";
import { EntitlementService } from "./entitlement.service";
import { AI_DAILY_CAPS, PREMIUM_PLAN } from "./premium.config";
import type { CheckoutResource, PlansResource, PremiumMeResource } from "./premium.schema";

/** PREM-01 — the Premium product: what is on sale, what a learner has, and opening a payOS checkout for it. */
@Injectable()
export class PremiumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly entitlements: EntitlementService,
  ) {}

  plans(): PlansResource {
    return {
      plan: { code: PREMIUM_PLAN.code, priceVnd: PREMIUM_PLAN.priceVnd, days: PREMIUM_PLAN.days },
      purchasable: this.payments.provider.available,
      caps: { free: { ...AI_DAILY_CAPS.FREE }, premium: { ...AI_DAILY_CAPS.PREMIUM } },
    };
  }

  async me(userId: string, now: Date = new Date()): Promise<PremiumMeResource> {
    const entitlement = await this.entitlements.resolve(userId, now);
    const pending = await this.prisma.order.findFirst({
      where: { learnerId: userId, product: "PREMIUM", status: "PENDING", expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
      select: { expiresAt: true },
    });
    const verdict = canBuy(entitlement.tier, now, entitlement.latestEndsAt);
    const caps = Object.fromEntries(Object.keys(AI_DAILY_CAPS.FREE).map((feature) => [feature, capFor(entitlement.tier, feature as keyof typeof AI_DAILY_CAPS.FREE)])) as PremiumMeResource["caps"];
    return {
      tier: entitlement.tier,
      premiumUntil: entitlement.premiumUntil?.toISOString() ?? null,
      caps,
      canPurchase: this.payments.provider.available && verdict.ok,
      pendingCheckout: pending ? { expiresAt: pending.expiresAt.toISOString() } : null,
    };
  }

  /**
   * Opens a payment link for one Premium period. The amount, the days and the commission are the server's constants;
   * the order stays PENDING until the signed webhook says it was paid. An older unpaid link of this learner is
   * cancelled first (and a payment that still reaches it is refunded by hand, never granted).
   */
  async checkout(userId: string, returnUrl: string, now: Date = new Date()): Promise<CheckoutResource> {
    if (!this.payments.provider.available) throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });

    // A purchase never guesses the plan: if it cannot be read, no link is opened (otherwise staff could buy or the 365-day cap be skipped).
    let entitlement;
    try {
      entitlement = await this.entitlements.resolveStrict(userId, now);
    } catch {
      throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });
    }
    const verdict = canBuy(entitlement.tier, now, entitlement.latestEndsAt);
    if (!verdict.ok) throw new ConflictException({ code: verdict.code, message: verdict.message });

    const expiresAt = new Date(now.getTime() + PREMIUM_PLAN.checkoutHoldMinutes * 60_000);
    const provider = this.payments.provider;
    const { orderId, superseded } = await this.prisma.$transaction(async (tx) => {
      // The learner's row is locked first, so two parallel checkouts are counted and superseded one after the other.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      // The first check ran before this lock: a grant that landed meanwhile (a payment, an admin) must still respect the cap and the staff rule.
      let fresh;
      try {
        fresh = await this.entitlements.resolveStrict(userId, now, tx);
      } catch {
        // Same answer as the first read: the plan cannot be read, so no link is opened (the transaction rolls back, no order is written).
        throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });
      }
      const again = canBuy(fresh.tier, now, fresh.latestEndsAt);
      if (!again.ok) throw new ConflictException({ code: again.code, message: again.message });
      const recent = await tx.order.count({ where: { learnerId: userId, product: "PREMIUM", createdAt: { gte: new Date(now.getTime() - 3_600_000) } } });
      if (recent >= PREMIUM_PLAN.checkoutsPerHour) throw new HttpException({ code: "CHECKOUT_LIMIT", message: "Too many payment links were opened. Please try again later." }, HttpStatus.TOO_MANY_REQUESTS);
      const older = await tx.order.findMany({ where: { learnerId: userId, product: "PREMIUM", status: "PENDING" }, select: { id: true, provider: true, providerReference: true } });
      if (older.length) await tx.order.updateMany({ where: { id: { in: older.map((order) => order.id) }, status: "PENDING" }, data: { status: "CANCELLED" } });
      const created = await tx.order.create({
        data: {
          learnerId: userId,
          product: "PREMIUM",
          premiumDays: PREMIUM_PLAN.days,
          amountVnd: PREMIUM_PLAN.priceVnd,
          // The platform keeps the whole price: there is no tutor to pay.
          commissionBps: 10_000,
          commissionVnd: PREMIUM_PLAN.priceVnd,
          tutorEarningVnd: 0,
          provider: provider.name,
          testMode: provider.isTestMode,
          expiresAt,
        },
        select: { id: true },
      });
      return { orderId: created.id, superseded: older };
    });
    // After the commit and never in the way of the checkout: the old links stop accepting money.
    for (const old of superseded) this.payments.cancelCheckout(old.provider, old.providerReference);

    let reference: string | null = null;
    try {
      const checkout = await provider.createCheckout({ orderId, amountVnd: PREMIUM_PLAN.priceVnd, description: "IELTS Water Premium", returnUrl, expiresAt });
      // Remember the link before anything can fail, so a created link is always cancelled on failure.
      reference = checkout.reference;
      if (!checkout.redirectUrl) throw new PaymentsUnavailableError();
      await this.prisma.order.update({ where: { id: orderId }, data: { providerReference: checkout.reference } });
      return { redirectUrl: checkout.redirectUrl, amountVnd: PREMIUM_PLAN.priceVnd, days: PREMIUM_PLAN.days, expiresAt: expiresAt.toISOString() };
    } catch (error) {
      // The link may exist at payOS without the order keeping its reference: stop it first, whatever happens to the order update.
      if (reference) this.payments.cancelCheckout(provider.name, reference);
      try {
        await this.prisma.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
      } catch {
        // The hold sweep expires the order later; the original error below is the one the caller needs.
      }
      // An order code that collides with an earlier order (unique providerReference) is a failed checkout too.
      const collided = (error as { code?: string }).code === "P2002";
      if (error instanceof PaymentsUnavailableError || error instanceof PayosApiError || collided) throw new ServiceUnavailableException({ code: "PAYMENTS_UNAVAILABLE", message: "Payments are not available yet." });
      throw error;
    }
  }
}
