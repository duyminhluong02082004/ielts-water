import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { PrismaService } from "../prisma/prisma.service";
import { ProgressService } from "../progress/progress.service";
import { dayKey, shiftDay } from "../progress/progress-rules";
import {
  draftJournal,
  evaluateAchievements,
  JOURNAL_DAYS_BACK,
  type AchievementFacts,
  type AchievementStatus,
  type JournalItem,
  type JournalSummary,
} from "./achievements.rules";
import { CommunityService, type PostView } from "./community.service";

type Skill = keyof AchievementFacts["bestBand"];

/**
 * SOC-02 — what the community can say about a learner's real work: the
 * achievements their data has earned, and a study-journal entry built from a
 * day's submitted attempts. Both read the stored results; neither takes a
 * number, a band or a claim from the client.
 */
@Injectable()
export class AchievementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
    private readonly community: CommunityService,
  ) {}

  async list(userId: string, timeZone: string): Promise<(AchievementStatus & { sharedPostId: string | null })[]> {
    const [statuses, shared] = await Promise.all([this.evaluate(userId, timeZone), this.sharedPosts(userId)]);
    return statuses.map((status) => ({ ...status, sharedPostId: shared.get(status.key) ?? null }));
  }

  /** Posts an earned achievement. The title and the evidence are the server's; the words are the learner's. */
  async share(user: AuthenticatedUser, key: string, input: { body?: string; visibility: "PUBLIC" | "PRIVATE"; timeZone: string }): Promise<PostView> {
    const status = (await this.evaluate(user.id, input.timeZone)).find((entry) => entry.key === key);
    if (!status) throw new NotFoundException({ code: "ACHIEVEMENT_NOT_FOUND", message: "No such achievement." });
    if (!status.earned) throw new UnprocessableEntityException({ code: "NOT_EARNED", message: "This achievement has not been earned yet." });
    if ((await this.sharedPosts(user.id)).has(key)) throw new ConflictException({ code: "ALREADY_SHARED", message: "This achievement has already been shared." });

    return this.community.insert(user, {
      type: "ACHIEVEMENT",
      title: `${status.icon} ${status.title}`,
      body: input.body?.trim() || status.description,
      tags: [],
      visibility: input.visibility,
      attachment: { kind: "achievement", key: status.key, icon: status.icon, title: status.title, description: status.description, target: status.progress.target, verifiedAt: new Date().toISOString() },
    });
  }

  async journalSummary(userId: string, date: string, timeZone: string): Promise<JournalSummary & { draft: string }> {
    this.assertJournalDate(date, timeZone);
    const summary = await this.summarise(userId, date, timeZone);
    return { ...summary, draft: summary.activities ? draftJournal(summary) : "" };
  }

  /** A journal entry about a day with real activity; the day's summary is attached by the server. */
  async postJournal(
    user: AuthenticatedUser,
    input: { date: string; timeZone: string; body: string; tags: string[]; visibility: "PUBLIC" | "PRIVATE" },
  ): Promise<PostView> {
    this.assertJournalDate(input.date, input.timeZone);
    const summary = await this.summarise(user.id, input.date, input.timeZone);
    if (!summary.activities) throw new UnprocessableEntityException({ code: "NO_ACTIVITY", message: "There is no submitted work on that day." });
    const [year, month, day] = input.date.split("-");
    return this.community.insert(user, {
      type: "JOURNAL",
      title: `Nhật ký học ${day}/${month}/${year}`,
      body: input.body,
      tags: input.tags,
      visibility: input.visibility,
      attachment: { kind: "journal", ...summary },
    });
  }

  // ---- facts ----------------------------------------------------------------

  private async evaluate(userId: string, timeZone: string): Promise<AchievementStatus[]> {
    const [overview, streak, objective, writing, speaking, savedWords] = await Promise.all([
      this.progress.getOverview(userId),
      this.progress.getStreak(userId, { tz: timeZone }),
      this.prisma.attempt.findMany({
        where: { userId, status: "SUBMITTED", skill: { in: ["READING", "LISTENING"] }, bandEstimate: { not: null } },
        orderBy: { bandEstimate: "desc" },
        distinct: ["skill"],
        select: { id: true, skill: true, bandEstimate: true },
      }),
      this.prisma.writingAssessment.findFirst({
        where: { userId, status: "COMPLETED", estimatedBand: { not: null } },
        orderBy: { estimatedBand: "desc" },
        select: { attemptId: true, estimatedBand: true },
      }),
      this.prisma.speakingAssessment.findFirst({
        where: { userId, assessor: "AI", overallBand: { not: null } },
        orderBy: { overallBand: "desc" },
        select: { attemptId: true, overallBand: true },
      }),
      this.prisma.savedVocabularyItem.count({ where: { userId } }),
    ]);

    const bestBand: AchievementFacts["bestBand"] = { READING: null, LISTENING: null, WRITING: null, SPEAKING: null };
    for (const row of objective) bestBand[row.skill as Skill] = { band: row.bandEstimate as number, attemptId: row.id };
    if (writing) bestBand.WRITING = { band: writing.estimatedBand as number, attemptId: writing.attemptId };
    if (speaking) bestBand.SPEAKING = { band: speaking.overallBand as number, attemptId: speaking.attemptId };

    return evaluateAchievements({
      longestStreak: streak.longestStreak,
      completedActivities: overview.overall.completedActivities,
      bestBand,
      savedWords,
    });
  }

  /** key → id of the learner's live post sharing it. */
  private async sharedPosts(userId: string): Promise<Map<string, string>> {
    const posts = await this.prisma.post.findMany({
      where: { authorId: userId, type: "ACHIEVEMENT", deletedAt: null },
      select: { id: true, attachment: true },
    });
    const shared = new Map<string, string>();
    for (const post of posts) {
      const key = (post.attachment as { key?: unknown } | null)?.key;
      if (typeof key === "string") shared.set(key, post.id);
    }
    return shared;
  }

  private assertJournalDate(date: string, timeZone: string) {
    const today = dayKey(new Date(), timeZone);
    if (date > today || date < shiftDay(today, -JOURNAL_DAYS_BACK)) {
      throw new UnprocessableEntityException({ code: "DATE_OUT_OF_RANGE", message: `A journal entry can be about today or the last ${JOURNAL_DAYS_BACK} days.` });
    }
  }

  /** The day's submitted attempts, from Progress's own history (titles, words, speaking time) plus the stored scores. */
  private async summarise(userId: string, date: string, timeZone: string): Promise<JournalSummary> {
    const items: (JournalItem & { attemptId: string })[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await this.progress.getHistory(userId, { limit: 50, cursor });
      let reachedEarlier = false;
      for (const item of result.items) {
        const day = dayKey(new Date(item.submittedAt), timeZone);
        if (day < date) {
          reachedEarlier = true;
          break;
        }
        if (day !== date) continue;
        items.push({
          attemptId: item.attemptId,
          skill: item.skill,
          title: item.title,
          kind: item.kind,
          section: item.section,
          task: item.task,
          part: item.part,
          score: item.score,
          maxScore: item.maxScore,
          accuracy: item.accuracy,
          bandEstimate: item.bandEstimate,
          wordCount: item.wordCount,
          speakingSeconds: item.speakingSeconds,
          timeSpentSeconds: item.timeSpentSeconds,
        });
      }
      if (reachedEarlier || !result.nextCursor) break;
      cursor = result.nextCursor;
    }

    // Progress leaves Reading's score out of its history (Reading titles and
    // scores its own pages); a journal still reports what was stored.
    const readingIds = items.filter((item) => item.skill === "READING").map((item) => item.attemptId);
    if (readingIds.length) {
      const stored = await this.prisma.attempt.findMany({ where: { id: { in: readingIds }, userId }, select: { id: true, score: true, maxScore: true, bandEstimate: true } });
      const byId = new Map(stored.map((row) => [row.id, row]));
      for (const item of items) {
        const row = byId.get(item.attemptId);
        if (!row || row.score === null || !row.maxScore) continue;
        item.score = row.score;
        item.maxScore = row.maxScore;
        item.accuracy = Math.round((row.score / row.maxScore) * 100);
        item.bandEstimate = row.bandEstimate;
      }
    }

    // Oldest first reads as the day went. Attempt ids stay out of what is published.
    const ordered: JournalItem[] = items.reverse().map((item) => {
      const published: Partial<typeof item> = { ...item };
      delete published.attemptId;
      return published as JournalItem;
    });
    return {
      date,
      timeZone,
      activities: ordered.length,
      studySeconds: ordered.reduce((sum, item) => sum + (item.timeSpentSeconds ?? 0), 0),
      items: ordered,
    };
  }
}
