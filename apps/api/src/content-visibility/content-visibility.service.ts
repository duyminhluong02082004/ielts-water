import { GoneException, Injectable, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/current-user";
import { PrismaService } from "../prisma/prisma.service";
import { findReadingLesson } from "../reading/reading-content";
import { mockSlugForLesson } from "../speaking/speaking.schema";

/**
 * ADM-02 — one answer to "may a learner see / start this content?" for all four skills.
 *
 * Listening, Writing and Speaking keep a `status` column; Reading is authored
 * as files, so its only state is an optional ContentVisibility row. Both are
 * folded into one status vocabulary here so no caller has to know which skill
 * stores it how:
 *
 *   PUBLISHED  visible to everybody, startable
 *   DRAFT      never released; nobody but an admin knows it exists
 *   HIDDEN     released once, taken down by an admin
 *   ARCHIVED   retired (Writing and Speaking only)
 *
 * Rules (docs/architecture/adm-02-content-management.md §4):
 *  - Lists show only PUBLISHED.
 *  - A direct read of a non-PUBLISHED item is allowed for an ADMIN (preview) and
 *    for a learner who already has an attempt on it (their own history and
 *    review keep working); everyone else gets 404 (DRAFT) or 410 (HIDDEN, ARCHIVED).
 *  - Starting a *new* attempt on a non-PUBLISHED item is refused for everybody.
 *  - Content this service cannot resolve at all (no row, no file) is "unknown":
 *    it is not blocked, so existing behaviour for test data and retired
 *    lessonIds is unchanged.
 */
export type ContentSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type ContentStatus = "PUBLISHED" | "DRAFT" | "HIDDEN" | "ARCHIVED";

const LISTENING_SECTION = /^(.+):section-(\d+)$/;

/** The authored slug an attempt's lessonId refers to: a Listening section practice and a live Speaking test map to their parent. */
export function contentSlugFor(skill: ContentSkill, lessonId: string): string {
  if (skill === "LISTENING") return LISTENING_SECTION.exec(lessonId)?.[1] ?? lessonId;
  if (skill === "SPEAKING") return mockSlugForLesson(lessonId);
  return lessonId;
}

/** How long after a hide a draft that was begun before it may still be submitted. */
export const DRAFT_GRACE_MS = 24 * 60 * 60 * 1000;

export type ContentState = { status: ContentStatus; hiddenAt: Date | null };

/** The end of the grace window, or null when the item was not taken down from published (or has no hide time). */
export function graceEnd(state: ContentState): Date | null {
  return (state.status === "HIDDEN" || state.status === "ARCHIVED") && state.hiddenAt ? new Date(state.hiddenAt.getTime() + DRAFT_GRACE_MS) : null;
}

/** A draft begun BEFORE the hide, still inside the window. A start after the hide, or outside the window, is not. */
export function withinGrace(state: ContentState, startedAt: Date | undefined, now: Date = new Date()): boolean {
  const end = graceEnd(state);
  if (!end || !state.hiddenAt || !startedAt || Number.isNaN(startedAt.getTime())) return false;
  // The time is the client's claim, so bound it: not in the future, and not older than the window itself
  // (a draft begun more than 24 h before the hide would have been submitted or abandoned long ago).
  const tooOld = startedAt.getTime() < state.hiddenAt.getTime() - DRAFT_GRACE_MS;
  return startedAt < state.hiddenAt && startedAt <= now && !tooOld && now < end;
}

/** Parses a client-sent ISO time; anything else is "no claim". */
export function parseStartedAt(value: string | undefined | null): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export const HIDDEN_MESSAGE = "Bài này đang tạm ẩn.";

@Injectable()
export class ContentVisibilityService {
  constructor(private readonly prisma: PrismaService) {}

  /** The state of one authored item, or null when it does not exist. `lessonId` may be an attempt's lessonId. */
  async stateOf(skill: ContentSkill, lessonId: string): Promise<ContentState | null> {
    const slug = contentSlugFor(skill, lessonId);
    switch (skill) {
      case "READING": {
        if (!findReadingLesson(slug)) return null;
        const row = await this.prisma.contentVisibility.findUnique({ where: { skill_contentId: { skill, contentId: slug } }, select: { hidden: true, hiddenAt: true } });
        return row?.hidden ? { status: "HIDDEN", hiddenAt: row.hiddenAt } : { status: "PUBLISHED", hiddenAt: null };
      }
      case "LISTENING":
        return this.prisma.listeningTest.findUnique({ where: { slug }, select: { status: true, hiddenAt: true } });
      case "WRITING":
        return this.prisma.writingTask.findUnique({ where: { slug }, select: { status: true, hiddenAt: true } });
      case "SPEAKING": {
        const topic = await this.prisma.speakingTopic.findUnique({ where: { slug }, select: { status: true, hiddenAt: true } });
        if (topic) return topic;
        return this.prisma.speakingMockTest.findUnique({ where: { slug }, select: { status: true, hiddenAt: true } });
      }
    }
  }

  /** The status of one authored item, or null when it does not exist. */
  async statusOf(skill: ContentSkill, lessonId: string): Promise<ContentStatus | null> {
    return (await this.stateOf(skill, lessonId))?.status ?? null;
  }

  /** The slugs of Reading lessons an admin has hidden (the Reading catalogue is files, so the list is "all minus these"). */
  async hiddenReadingSlugs(): Promise<string[]> {
    const rows = await this.prisma.contentVisibility.findMany({ where: { skill: "READING", hidden: true }, select: { contentId: true }, orderBy: { contentId: "asc" } });
    return rows.map((row) => row.contentId);
  }

  /** Does this learner have an attempt on the item (any state, or only one still in progress)? Their own history stays readable. */
  async hasOwnAttempt(userId: string, skill: ContentSkill, slug: string, only?: "IN_PROGRESS" | "SUBMITTED"): Promise<boolean> {
    const lessonIds = [slug];
    if (skill === "LISTENING") lessonIds.push(...(await this.sectionLessonIds(slug)));
    if (skill === "SPEAKING" && slug.startsWith("spk-mock-")) lessonIds.push(`spk-live-${slug.slice("spk-mock-".length)}`);
    const attempt = await this.prisma.attempt.findFirst({ where: { userId, skill, lessonId: { in: lessonIds }, ...(only ? { status: only } : {}) }, select: { id: true } });
    return Boolean(attempt);
  }

  /** A draft of the learner's own still in progress on the item: they may carry on with it even though it is hidden. */
  hasOpenAttempt(userId: string, skill: ContentSkill, slug: string): Promise<boolean> {
    return this.hasOwnAttempt(userId, skill, slug, "IN_PROGRESS");
  }

  /** A finished attempt of the learner's own: they may keep studying the item read-only (never start it again). */
  hasSubmittedAttempt(userId: string, skill: ContentSkill, slug: string): Promise<boolean> {
    return this.hasOwnAttempt(userId, skill, slug, "SUBMITTED");
  }

  /**
   * Can the viewer read this item's content? Resolves with the status so a caller
   * can tell the learner why not. Throws nothing; see `assertReadable` for the HTTP form.
   * `draftStartedAt` is a client's claim that it began a draft at that time (a local draft
   * the server has never seen): it opens the item only inside the grace window of a hide.
   */
  async readAccess(skill: ContentSkill, lessonId: string, viewer: AuthenticatedUser | null, draftStartedAt?: Date): Promise<{ status: ContentStatus | null; allowed: boolean; graceUntil: Date | null }> {
    const state = await this.stateOf(skill, lessonId);
    const status = state?.status ?? null;
    const graceUntil = state ? graceEnd(state) : null;
    if (state === null || state.status === "PUBLISHED") return { status, allowed: true, graceUntil };
    if (viewer?.role === "ADMIN") return { status, allowed: true, graceUntil };
    if (withinGrace(state, draftStartedAt)) return { status, allowed: true, graceUntil };
    // DRAFT was never released, so there is no history to protect.
    if (viewer && state.status !== "DRAFT" && (await this.hasOwnAttempt(viewer.id, skill, contentSlugFor(skill, lessonId)))) return { status, allowed: true, graceUntil };
    return { status, allowed: false, graceUntil };
  }

  /** 404 for a draft, 410 `CONTENT_HIDDEN` for hidden or archived content; no-op when the viewer may read it. */
  async assertReadable(skill: ContentSkill, lessonId: string, viewer: AuthenticatedUser | null, draftStartedAt?: Date): Promise<void> {
    const { status, allowed } = await this.readAccess(skill, lessonId, viewer, draftStartedAt);
    if (!allowed) throw unavailable(status);
  }

  /**
   * Refuses a NEW attempt on content that is not published. Unknown content passes (see the class comment).
   * Learners keep drafts on their own device and only create the server attempt at submit, so an attempt
   * that was *started before* the hide, and arrives within DRAFT_GRACE_MS of it, is still accepted.
   * An admin is not exempt: previewing hidden content is read-only (nothing an admin submits there is
   * saved), so previews can never appear in attempt counts or progress.
   */
  async assertStartable(skill: ContentSkill, lessonId: string, startedAt?: Date): Promise<void> {
    const state = await this.stateOf(skill, lessonId);
    if (state === null || state.status === "PUBLISHED") return;
    if (withinGrace(state, startedAt)) return;
    throw unavailable(state.status);
  }

  private async sectionLessonIds(slug: string): Promise<string[]> {
    const sections = await this.prisma.listeningSection.findMany({ where: { test: { slug } }, select: { sectionNumber: true } });
    return sections.map((section) => `${slug}:section-${section.sectionNumber}`);
  }
}

export function unavailable(status: ContentStatus | null): NotFoundException | GoneException {
  if (status === "HIDDEN" || status === "ARCHIVED") return new GoneException({ code: "CONTENT_HIDDEN", message: HIDDEN_MESSAGE });
  return new NotFoundException({ code: "CONTENT_NOT_FOUND", message: "Không tìm thấy nội dung này." });
}
