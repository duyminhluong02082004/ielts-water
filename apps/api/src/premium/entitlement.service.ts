import { HttpException, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { capFor, dailyLimitError, tierOf } from "./entitlement.rules";
import type { AiFeature, Tier } from "./premium.config";

/** premiumUntil: only while PREMIUM is running. latestEndsAt: the end of the newest grant, running or not (a renewal continues from it). */
export type Entitlement = { tier: Tier; premiumUntil: Date | null; latestEndsAt: Date | null };

/** Anything that can read a user: the Prisma client, or a transaction of it (a purchase re-reads under its lock). */
type UserReader = Pick<PrismaService, "user">;

/** PREM-01 — decides every AI daily cap. One query per decision; nothing is cached across requests. */
@Injectable()
export class EntitlementService {
  private readonly log = new Logger("Entitlements");

  constructor(private readonly prisma: PrismaService) {}

  /** Role and latest grant in one read; throws when the read fails (a purchase must not guess). */
  async resolveStrict(userId: string, now: Date = new Date(), client: UserReader = this.prisma): Promise<Entitlement> {
    return this.load(userId, now, client);
  }

  /** Same, but any failure falls back to the Free caps (never to more than the user has paid for). */
  async resolve(userId: string, now: Date = new Date()): Promise<Entitlement> {
    try {
      return await this.load(userId, now);
    } catch (error) {
      this.log.warn(`Could not read the plan of a user; using Free caps: ${String(error)}`);
      return { tier: "FREE", premiumUntil: null, latestEndsAt: null };
    }
  }

  /** The one query behind both readers. */
  private async load(userId: string, now: Date, client: UserReader = this.prisma): Promise<Entitlement> {
    const user = await client.user.findUnique({
      where: { id: userId },
      select: { role: true, premiumGrants: { orderBy: { endsAt: "desc" }, take: 1, select: { endsAt: true } } },
    });
    if (!user) return { tier: "FREE", premiumUntil: null, latestEndsAt: null };
    const latest = user.premiumGrants[0]?.endsAt ?? null;
    const tier = tierOf(user.role, latest, now);
    return { tier, premiumUntil: tier === "PREMIUM" ? latest : null, latestEndsAt: latest };
  }

  /** `known`: a tier the caller already resolved in this request, so it is not read again. */
  async limitFor(userId: string, feature: AiFeature, known?: Tier): Promise<{ limit: number; tier: Tier }> {
    const tier = known ?? (await this.resolve(userId)).tier;
    return { limit: capFor(tier, feature), tier };
  }

  /** 429 AI_DAILY_LIMIT (with details) when the learner has used the cap of their tier. */
  async assertUnder(userId: string, feature: AiFeature, used: () => Promise<number>, known?: Tier): Promise<void> {
    const { limit, tier } = await this.limitFor(userId, feature, known);
    if ((await used()) >= limit) {
      const { status, body } = dailyLimitError(feature, tier);
      throw new HttpException(body, status);
    }
  }

  async remaining(userId: string, feature: AiFeature, used: () => Promise<number>, known?: Tier): Promise<number> {
    const { limit } = await this.limitFor(userId, feature, known);
    return Math.max(0, limit - (await used()));
  }

  /** True while under the cap (for features that fall back silently instead of refusing). */
  async hasRoom(userId: string, feature: AiFeature, used: () => Promise<number>): Promise<boolean> {
    const { limit } = await this.limitFor(userId, feature);
    return (await used()) < limit;
  }
}
