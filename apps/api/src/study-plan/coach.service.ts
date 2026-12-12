import { ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { AiService } from "../ai/ai.service";
import { AiError } from "../ai/ai.types";
import { PrismaService } from "../prisma/prisma.service";
import { dailyLimitError } from "../premium/entitlement.rules";
import { EntitlementService } from "../premium/entitlement.service";
import type { Tier } from "../premium/premium.config";
import { BandProgressService } from "./band-progress.service";
import { COACH_SYSTEM, CoachNoteSchema, buildCoachFacts, buildCoachPrompt, fallbackCoachNote, guardCoachReply, inputHashOf, type CoachNote } from "./coach.rules";
import type { StudyPlanQuery } from "./study-plan.schema";
import { StudyPlanService } from "./study-plan.service";

export type CoachResource = {
  status: "LOCKED" | "NO_GOAL" | "NOT_GENERATED" | "READY";
  note: (CoachNote & { generatedAt: string }) | null;
  remainingToday: number;
  aiAvailable: boolean;
};

const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * PREM-01 — the weekly AI Coach note (Premium and staff). The facts come from the plan and the band progress the
 * platform already computes; a note is cached per (learner, week, facts), so asking again with nothing new costs no call.
 */
@Injectable()
export class CoachService {
  private readonly log = new Logger("AiCoach");
  /** Learners with a paid model call running right now (this process): a second parallel POST is refused, so the cap holds before any money is spent. */
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly entitlements: EntitlementService,
    private readonly plans: StudyPlanService,
    private readonly progress: BandProgressService,
  ) {}

  /** Never calls the AI. A Free learner gets LOCKED and nothing else. */
  async get(userId: string, role: string, query: StudyPlanQuery, now: Date = new Date()): Promise<CoachResource> {
    const aiAvailable = this.ai.isConfigured;
    const { tier } = await this.entitlements.resolve(userId, now);
    if (tier === "FREE") return { status: "LOCKED", note: null, remainingToday: 0, aiAvailable };
    const plan = await this.plans.getPlan(userId, role, query, now);
    const remainingToday = await this.remaining(userId, now, tier);
    if (!plan.goal) return { status: "NO_GOAL", note: null, remainingToday, aiAvailable };
    const latest = await this.prisma.aiCoachNote.findFirst({ where: { userId, weekStart: weekDate(plan.weekStart) }, orderBy: { createdAt: "desc" }, select: { result: true, createdAt: true } });
    const note = latest ? toNote(latest.result, latest.createdAt) : null;
    return { status: note ? "READY" : "NOT_GENERATED", note, remainingToday, aiAvailable };
  }

  async generate(userId: string, role: string, query: StudyPlanQuery, now: Date = new Date()): Promise<CoachResource> {
    const { tier } = await this.entitlements.resolve(userId, now);
    if (tier === "FREE") throw new ForbiddenException({ code: "PREMIUM_REQUIRED", message: "The AI Coach is a Premium feature.", details: { upgradeUrl: "/premium" } });
    if (!this.ai.isConfigured) throw new ServiceUnavailableException({ code: "AI_NOT_CONFIGURED", message: "The AI Coach is not available." });

    // The guard comes first, before the cache read and the cap check: a second request then cannot read a count that the running one
    // is about to change and start another paid call. It is released in finally, whatever happens.
    if (this.inFlight.has(userId)) throw new ConflictException({ code: "COACH_IN_PROGRESS", message: "A note is already being written. Please wait a moment." });
    this.inFlight.add(userId);
    try {
      return await this.generateGuarded(userId, role, query, now, tier);
    } finally {
      this.inFlight.delete(userId);
    }
  }

  private async generateGuarded(userId: string, role: string, query: StudyPlanQuery, now: Date, tier: Tier): Promise<CoachResource> {
    const [plan, progress] = await Promise.all([this.plans.getPlan(userId, role, query, now), this.progress.getBandProgress(userId, role, query, now)]);
    const facts = buildCoachFacts(plan, progress);
    if (!facts) throw new ConflictException({ code: "NO_GOAL", message: "Set a goal first." });
    const inputHash = inputHashOf(facts);
    const weekStart = weekDate(facts.weekStart);

    // The same facts again: the note already written, without using one of the day's calls.
    const cached = await this.prisma.aiCoachNote.findUnique({ where: { userId_weekStart_inputHash: { userId, weekStart, inputHash } }, select: { result: true, createdAt: true } });
    const cachedNote = cached ? toNote(cached.result, cached.createdAt) : null;
    if (cachedNote) return { status: "READY", note: cachedNote, remainingToday: await this.remaining(userId, now, tier), aiAvailable: true };

    await this.entitlements.assertUnder(userId, "AI_COACH", () => this.used(userId, now), tier);

    let generated;
    try {
      generated = await this.ai.generate({ name: "ai-coach", system: COACH_SYSTEM, prompt: buildCoachPrompt(facts), schema: CoachNoteSchema, temperature: 0.4, maxOutputTokens: 1_024, lowLatency: true, live: true });
    } catch (error: unknown) {
      const code = error instanceof AiError ? error.code : "INTERNAL_ERROR";
      const busy = code === "RATE_LIMITED" || code === "PROVIDER_ERROR" || code === "TIMEOUT";
      throw new HttpException(
        { code: busy ? "AI_BUSY" : "AI_FAILED", message: busy ? "The coach is busy right now. Please try again." : "The coach could not write a note." },
        busy ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY,
      );
    }

    const verdict = guardCoachReply(generated.data, facts);
    const guarded = !verdict.ok;
    // Reason only: neither the learner's facts nor the model's text is logged.
    if (!verdict.ok) this.log.warn(`coach reply refused by the guard: reason=${verdict.reason} model=${generated.model}`);
    const note = verdict.ok ? verdict.note : fallbackCoachNote(facts);

    // Lock order is User, then the rows below. Count and insert happen under the learner's row lock, so parallel requests
    // are decided one after the other: none goes over the cap, and a request whose facts were already saved just reads that note.
    const saved = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      const existing = await tx.aiCoachNote.findUnique({ where: { userId_weekStart_inputHash: { userId, weekStart, inputHash } }, select: { result: true, createdAt: true } });
      if (existing) return existing;
      const { limit } = await this.entitlements.limitFor(userId, "AI_COACH", tier);
      const used = await tx.aiCoachNote.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - WINDOW_MS) } } });
      if (used >= limit) {
        const { status, body } = dailyLimitError("AI_COACH", tier);
        throw new HttpException(body, status);
      }
      return tx.aiCoachNote.create({ data: { userId, weekStart, inputHash, result: note, guarded, provider: generated.provider, model: generated.model }, select: { result: true, createdAt: true } });
    });
    return { status: "READY", note: toNote(saved.result, saved.createdAt), remainingToday: await this.remaining(userId, now, tier), aiAvailable: true };
  }

  private used(userId: string, now: Date): Promise<number> {
    return this.prisma.aiCoachNote.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - WINDOW_MS) } } });
  }

  private remaining(userId: string, now: Date, tier: Tier): Promise<number> {
    return this.entitlements.remaining(userId, "AI_COACH", () => this.used(userId, now), tier);
  }
}

/** A stored week start ("YYYY-MM-DD", the learner's calendar) as the DATE column's value. */
const weekDate = (weekStart: string): Date => new Date(`${weekStart}T00:00:00.000Z`);

function toNote(result: unknown, createdAt: Date): CoachResource["note"] {
  const parsed = CoachNoteSchema.safeParse(result);
  return parsed.success ? { ...parsed.data, generatedAt: createdAt.toISOString() } : null;
}
