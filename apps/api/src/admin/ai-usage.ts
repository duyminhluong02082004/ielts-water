import type { PrismaService } from "../prisma/prisma.service";

/**
 * ADM-01 — how much AI each person (or the whole site) used, counted from the
 * rows the AI features already write. No new table and no stored content: a
 * count is "how many requests", never "what was asked".
 *
 * One entry per kind of request. A row is one request: a cached explanation
 * is attributed to the learner who first asked (`requestedById`), which is
 * also how the per-learner daily limit counts it.
 */
export const AI_USAGE_TYPES = ["EXPLANATION", "PARAPHRASE_MAP", "WRITING_ASSESSMENT", "WRITING_UPGRADE", "SPEAKING_ASSESSMENT", "TUTOR_CHAT"] as const;
export type AiUsageType = (typeof AI_USAGE_TYPES)[number];
export type AiUsageCounts = Record<AiUsageType, number>;

type Scope = { userId?: string };

/** Counts per type since a moment, for one user or (no userId) everyone. */
export async function aiUsageCounts(prisma: PrismaService, since: Date, scope: Scope = {}): Promise<AiUsageCounts> {
  const { userId } = scope;
  const created = { gte: since };
  const [explanation, paraphrase, assessment, upgrade, speaking, chat] = await Promise.all([
    prisma.answerExplanation.count({ where: { createdAt: created, ...(userId ? { requestedById: userId } : {}) } }),
    prisma.readingParaphraseMap.count({ where: { createdAt: created, ...(userId ? { requestedById: userId } : {}) } }),
    prisma.writingAssessment.count({ where: { createdAt: created, ...(userId ? { userId } : {}) } }),
    prisma.writingSentenceUpgrade.count({ where: { createdAt: created, ...(userId ? { userId } : {}) } }),
    prisma.speakingAssessment.count({ where: { createdAt: created, assessor: "AI", ...(userId ? { userId } : {}) } }),
    // A chat request is the learner's message; the assistant's reply is the answer to it, not a second request.
    prisma.tutorMessage.count({ where: { createdAt: created, role: "USER", ...(userId ? { conversation: { userId } } : {}) } }),
  ]);
  return {
    EXPLANATION: explanation,
    PARAPHRASE_MAP: paraphrase,
    WRITING_ASSESSMENT: assessment,
    WRITING_UPGRADE: upgrade,
    SPEAKING_ASSESSMENT: speaking,
    TUTOR_CHAT: chat,
  };
}

export type RecentAiRequest = { type: AiUsageType; at: string };

/** The latest requests by one user, newest first. Type and time only — never the content. */
export async function recentAiRequests(prisma: PrismaService, userId: string, limit = 20): Promise<RecentAiRequest[]> {
  const take = limit;
  const order = { createdAt: "desc" as const };
  const select = { createdAt: true };
  const [explanation, paraphrase, assessment, upgrade, speaking, chat] = await Promise.all([
    prisma.answerExplanation.findMany({ where: { requestedById: userId }, orderBy: order, take, select }),
    prisma.readingParaphraseMap.findMany({ where: { requestedById: userId }, orderBy: order, take, select }),
    prisma.writingAssessment.findMany({ where: { userId }, orderBy: order, take, select }),
    prisma.writingSentenceUpgrade.findMany({ where: { userId }, orderBy: order, take, select }),
    prisma.speakingAssessment.findMany({ where: { userId, assessor: "AI" }, orderBy: order, take, select }),
    prisma.tutorMessage.findMany({ where: { role: "USER", conversation: { userId } }, orderBy: order, take, select }),
  ]);
  const tag = (type: AiUsageType, rows: { createdAt: Date }[]) => rows.map((row) => ({ type, at: row.createdAt }));
  return [
    ...tag("EXPLANATION", explanation),
    ...tag("PARAPHRASE_MAP", paraphrase),
    ...tag("WRITING_ASSESSMENT", assessment),
    ...tag("WRITING_UPGRADE", upgrade),
    ...tag("SPEAKING_ASSESSMENT", speaking),
    ...tag("TUTOR_CHAT", chat),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit)
    .map((row) => ({ type: row.type, at: row.at.toISOString() }));
}
