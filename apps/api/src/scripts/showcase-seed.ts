import { createHash, randomUUID } from "node:crypto";
import { assertNoContactInfo } from "../tutors/contact-guard";
import { hashPassword, verifyPassword } from "../auth/password";
import { COMMENT_MAX } from "../community/community.schema";
import { normaliseBody } from "../community/community.rules";
import type { PrismaClient } from "../generated/prisma/client";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import type { VocabEntry } from "../arena/arena.rules";
import type { StorageService } from "../storage/storage.service";
import { initialsAvatarPng } from "./demo-avatar";
import { planArena, stableUuid } from "./showcase-arena";
import { PEOPLE } from "./demo-content";
import { SHOWCASE_LEARNERS, SHOWCASE_POSTS, SHOWCASE_TUTORS, showcaseEmail, type ShowcasePost } from "./showcase-content";

/**
 * SEED-01 — the core of `npm run seed:showcase`: makes a shared demo database look used, ADDITIVELY.
 *
 * Adds demo learners and three approved tutors (display names end in "(demo)", emails are @example.test), community
 * posts with comments, votes and tags, and finished rated Arena matches with ratings consistent with them.
 * It never deletes anything and never changes a row that is not its own: users are found by email, posts, comments and
 * matches have ids derived from a stable key, so a second run finds them and adds nothing. No attempts, scores, AI
 * assessments, bookings or payments are created.
 *
 * It takes its database client and storage as arguments and knows nothing about which database that is: the guards
 * that pin the target to a local `ielts_water_shared` / `ielts_water_demo` live in showcase-guards.ts and the CLI.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DEMO_SUFFIX = "(demo)";

export type ShowcaseOptions = {
  prisma: PrismaClient;
  storage: StorageService;
  /** The password of the demo accounts (only hashed, never printed). */
  password: string;
  now?: Date;
  /** Prefix of every demo email and of every derived id. Production use keeps the default. */
  namespace?: string;
  /** Give the tutors their weekly availability, which makes them bookable (and so payable) in the shared database. Off by default. */
  bookableTutors?: boolean;
  /** Rated Arena matches to create (default 36). */
  matchCount?: number;
  /** The vocabulary the Arena builds questions from; read from the database (as the engine does) when omitted. */
  pool?: VocabEntry[];
  log?: (message: string) => void;
};

type Counter = { created: number; present: number };
const counter = (): Counter => ({ created: 0, present: 0 });

export type ShowcaseSummary = {
  users: Counter;
  avatars: Counter;
  tutors: Counter;
  posts: Counter;
  comments: Counter;
  votes: Counter;
  matches: Counter;
  ratings: Counter;
};

export const DEFAULT_NAMESPACE = "showcase";
export const DEFAULT_MATCH_COUNT = 36;

/** Whether this is one of the rows the seed owns. */
export const isDemoEmail = (email: string) => email.toLowerCase().endsWith("@example.test");

const hashNumber = (key: string) => createHash("sha256").update(key).digest().readUInt32LE(0);

/** `count` people other than `exclude`, chosen by a stable hash of the key (the same post always gets the same voters). */
function pickPeople(everyone: string[], exclude: string[], count: number, key: string): string[] {
  return everyone
    .filter((person) => !exclude.includes(person))
    .sort((a, b) => hashNumber(`${key}:${a}`) - hashNumber(`${key}:${b}`))
    .slice(0, Math.max(0, count));
}

export const postId = (namespace: string, key: string) => stableUuid(`${namespace}:post:${key}`);
export const commentId = (namespace: string, postKey: string, index: number) => stableUuid(`${namespace}:comment:${postKey}:${index}`);
export const matchId = (namespace: string, index: number) => stableUuid(`${namespace}:arena:${index}`);

/** Throws when a post or comment of the content would be refused by the community's contact rules. */
export function assertContentIsClean(posts: ShowcasePost[]): void {
  for (const post of posts) {
    assertNoContactInfo({ title: post.title, body: post.body }, "community");
    for (const comment of post.comments) assertNoContactInfo({ body: comment.body }, "community");
  }
}

export async function seedShowcase(options: ShowcaseOptions): Promise<ShowcaseSummary> {
  const { prisma, storage } = options;
  const namespace = options.namespace ?? DEFAULT_NAMESPACE;
  const now = options.now ?? new Date();
  const log = options.log ?? (() => undefined);
  const summary: ShowcaseSummary = { users: counter(), avatars: counter(), tutors: counter(), posts: counter(), comments: counter(), votes: counter(), matches: counter(), ratings: counter() };

  assertContentIsClean(SHOWCASE_POSTS);
  if (!storage.isConfigured) throw new Error("File storage is not configured. Tutors are only listed in the directory with a profile picture, so the seed needs MinIO.");

  // The accounts of demo:setup (ielts_water_demo) already come with their own tutors and posts: seeding on top would duplicate them.
  const setupAccounts = await prisma.user.count({ where: { email: { in: PEOPLE.map((person) => person.email) } } });
  if (setupAccounts > 0) throw new Error("This database already holds the demo:setup accounts (demo.*@example.test), with their own tutors and posts. The showcase seed is for the shared database, not for a database built by demo:setup. Nothing was changed.");

  // ---- people ---------------------------------------------------------------------
  type Account = { key: string; email: string; displayName: string; initials: string; joinedDaysAgo: number; avatar: { top: [number, number, number]; bottom: [number, number, number] }; tutor: boolean };
  const accounts: Account[] = [
    ...SHOWCASE_LEARNERS.map((learner) => ({ ...learner, email: showcaseEmail(namespace, learner.key), tutor: false })),
    ...SHOWCASE_TUTORS.map((tutor) => ({ key: tutor.key, email: showcaseEmail(namespace, tutor.emailPart), displayName: tutor.person.displayName, initials: tutor.person.initials, joinedDaysAgo: tutor.person.joinedDaysAgo, avatar: tutor.person.avatar, tutor: true })),
  ];
  const ids = new Map<string, string>();
  let passwordHash: string | null = null;
  for (const account of accounts) {
    if (!account.displayName.endsWith(DEMO_SUFFIX) || !isDemoEmail(account.email)) throw new Error(`Refusing to seed "${account.displayName}": a demo account must end in "${DEMO_SUFFIX}" and use an @example.test email.`);
    const found = await prisma.user.findUnique({ where: { email: account.email }, select: { id: true, displayName: true, emailVerified: true, passwordHash: true } });
    if (found) {
      // Ours only if it looks exactly like what this seed creates (demo name, verified, DEMO_PASSWORD). Anything else is
      // someone else's account that happens to use the email: stop rather than guess.
      const ours = Boolean(found.displayName?.endsWith(DEMO_SUFFIX)) && found.emailVerified && Boolean(found.passwordHash) && (await verifyPassword(options.password, found.passwordHash as string));
      if (!ours) throw new Error(`The account ${account.email} exists but is not a demo account created by this seed (name, verified email and DEMO_PASSWORD must all match). Nothing was changed.`);
      ids.set(account.key, found.id);
      summary.users.present += 1;
    } else {
      passwordHash ??= await hashPassword(options.password);
      const created = await prisma.user.create({
        data: { email: account.email, displayName: account.displayName, role: "LEARNER", passwordHash, emailVerified: true, createdAt: new Date(now.getTime() - account.joinedDaysAgo * DAY) },
        select: { id: true },
      });
      ids.set(account.key, created.id);
      summary.users.created += 1;
    }
  }
  const idOf = (key: string) => {
    const id = ids.get(key);
    if (!id) throw new Error(`Unknown showcase person "${key}".`);
    return id;
  };

  // Profile pictures: only for accounts that have none. Tutors need one to be listed at all.
  for (const account of accounts) {
    const userId = idOf(account.key);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarKey: true } });
    if (row.avatarKey) {
      summary.avatars.present += 1;
      continue;
    }
    const bytes = initialsAvatarPng(account.initials, account.avatar.top, account.avatar.bottom);
    const key = `avatars/${userId}/${randomUUID()}.png`;
    try {
      await storage.put(key, bytes, "image/png");
    } catch (error) {
      if (account.tutor) throw new Error(`Could not store the profile picture of ${account.displayName}: ${(error as Error).message}`);
      log(`  warning: no profile picture for ${account.displayName} (${(error as Error).message})`);
      continue;
    }
    await prisma.user.update({ where: { id: userId }, data: { avatarKey: key, avatarUpdatedAt: now } });
    summary.avatars.created += 1;
  }

  // ---- tutors ---------------------------------------------------------------------
  for (const tutor of SHOWCASE_TUTORS) {
    const userId = idOf(tutor.key);
    const existing = await prisma.tutorProfile.findUnique({ where: { userId }, select: { id: true, _count: { select: { availability: true } } } });
    if (existing) {
      // Switching bookable tutors on later adds the weekly slots to a profile that has none; nothing else changes.
      if (options.bookableTutors && existing._count.availability === 0) await prisma.tutorAvailability.createMany({ data: tutor.profile.availability.map((slot) => ({ profileId: existing.id, ...slot })) });
      summary.tutors.present += 1;
      continue;
    }
    const submittedAt = new Date(now.getTime() - 12 * DAY);
    const reviewedAt = new Date(now.getTime() - 11 * DAY);
    const note = "Tài khoản demo: hồ sơ mẫu dùng để trưng bày, không phải người thật.";
    const checks = { photoClearFace: true, ieltsResultMatches: true, videoInterviewed: true };
    await prisma.$transaction(async (tx) => {
      const profile = await tx.tutorProfile.create({
        data: {
          userId,
          status: "APPROVED",
          headline: tutor.profile.headline,
          bio: tutor.profile.bio,
          specialties: tutor.profile.specialties,
          ieltsOverall: tutor.profile.ieltsOverall,
          teachingYears: tutor.profile.teachingYears,
          languages: ["Tiếng Việt", "English"],
          hourlyRateVnd: tutor.profile.hourlyRateVnd,
          // The same marks as the development identity check: recorded as test data, never shown as a real check.
          identityStatus: "VERIFIED",
          identityProvider: "mock",
          identityReference: `showcase_${stableUuid(`${namespace}:identity:${tutor.key}`)}`,
          identityCheckedAt: submittedAt,
          identityTestData: true,
          submittedAt,
          reviewedAt,
          reviewNote: note,
        },
        select: { id: true },
      });
      // No weekly slots unless asked: the shared database takes real payOS payments, and a bookable demo tutor could be paid.
      if (options.bookableTutors) await tx.tutorAvailability.createMany({ data: tutor.profile.availability.map((slot) => ({ profileId: profile.id, ...slot })) });
      // The approval, as an audit entry by the system (no admin account is created for a showcase).
      await tx.auditLog.create({
        data: { actorId: null, action: "tutor.approve", targetType: "TUTOR_PROFILE", targetId: profile.id, reason: note, metadata: { from: "SUBMITTED", to: "APPROVED", checks, system: true, seeded: true }, createdAt: reviewedAt },
      });
    });
    summary.tutors.created += 1;
  }

  // ---- community --------------------------------------------------------------------
  const everyone = accounts.map((account) => account.key);
  const existingPosts = new Set((await prisma.post.findMany({ where: { id: { in: SHOWCASE_POSTS.map((post) => postId(namespace, post.key)) } }, select: { id: true } })).map((row) => row.id));
  const tags = new Map((await prisma.communityTag.findMany({ select: { id: true, slug: true } })).map((tag) => [tag.slug, tag.id]));
  const clampToPast = (date: Date) => new Date(Math.min(date.getTime(), now.getTime() - 10 * 60_000));

  for (const post of SHOWCASE_POSTS) {
    const id = postId(namespace, post.key);
    if (existingPosts.has(id)) {
      summary.posts.present += 1;
      continue;
    }
    const tagIds = post.tags.map((slug) => {
      const tagId = tags.get(slug);
      if (!tagId) throw new Error(`The community tag "${slug}" does not exist in this database (is it migrated?).`);
      return tagId;
    });
    const author = idOf(post.by);
    const postedAt = clampToPast(new Date(now.getTime() - post.daysAgo * DAY - (3 + (hashNumber(post.key) % 8)) * HOUR));
    const comments = post.comments.map((comment, index) => ({ ...comment, id: commentId(namespace, post.key, index), at: clampToPast(new Date(postedAt.getTime() + comment.afterHours * HOUR)) }));
    // Replies point at an earlier comment of the same post, and one level deep like the app allows.
    const parentOf = (index: number): string | null => {
      const replyTo = post.comments[index].replyTo;
      if (replyTo === undefined) return null;
      if (replyTo >= index) throw new Error(`Comment ${index} of post ${post.key} replies to a later comment.`);
      return post.comments[replyTo].replyTo === undefined ? comments[replyTo].id : (comments[post.comments[replyTo].replyTo as number]?.id ?? null);
    };
    const upvoters = pickPeople(everyone, [post.by], post.up, `${post.key}:up`);
    const downvoters = pickPeople(everyone, [post.by, ...upvoters], post.down ?? 0, `${post.key}:down`);
    const lastActivityAt = comments.reduce((latest, comment) => (comment.at > latest ? comment.at : latest), postedAt);

    const voteCount = await prisma.$transaction(async (tx) => {
      await tx.post.create({
        data: {
          id,
          authorId: author,
          type: post.type,
          title: post.title ?? null,
          body: normaliseBody(post.body),
          visibility: "PUBLIC",
          score: upvoters.length - downvoters.length,
          upvotes: upvoters.length,
          downvotes: downvoters.length,
          commentCount: comments.length,
          lastActivityAt,
          createdAt: postedAt,
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
        },
      });
      const toComment = (comment: (typeof comments)[number], index: number) => {
        const voters = pickPeople(everyone, [comment.by], comment.up ?? 0, `${post.key}:comment:${index}`);
        return { voters, row: { id: comment.id, postId: id, authorId: idOf(comment.by), parentId: parentOf(index), body: normaliseBody(comment.body).slice(0, COMMENT_MAX), score: voters.length, upvotes: voters.length, createdAt: comment.at } };
      };
      const built = comments.map(toComment);
      // Top-level comments first, so a reply's parent is always there.
      await tx.comment.createMany({ data: built.filter((entry) => entry.row.parentId === null).map((entry) => entry.row) });
      await tx.comment.createMany({ data: built.filter((entry) => entry.row.parentId !== null).map((entry) => entry.row) });
      await tx.postVote.createMany({
        data: [
          ...upvoters.map((voter, order) => ({ postId: id, userId: idOf(voter), value: 1, createdAt: clampToPast(new Date(postedAt.getTime() + (order + 1) * 40 * 60_000)) })),
          ...downvoters.map((voter, order) => ({ postId: id, userId: idOf(voter), value: -1, createdAt: clampToPast(new Date(postedAt.getTime() + (order + 3) * 55 * 60_000)) })),
        ],
      });
      const commentVotes = built.flatMap((entry, index) => entry.voters.map((voter) => ({ commentId: entry.row.id, userId: idOf(voter), value: 1, createdAt: clampToPast(new Date(comments[index].at.getTime() + 30 * 60_000)) })));
      await tx.commentVote.createMany({ data: commentVotes });
      return upvoters.length + downvoters.length + commentVotes.length;
    });
    summary.posts.created += 1;
    summary.comments.created += comments.length;
    summary.votes.created += voteCount;
  }
  summary.comments.present = SHOWCASE_POSTS.filter((post) => existingPosts.has(postId(namespace, post.key))).reduce((sum, post) => sum + post.comments.length, 0);

  // ---- arena --------------------------------------------------------------------------
  const matchCount = options.matchCount ?? DEFAULT_MATCH_COUNT;
  const planned = Array.from({ length: matchCount }, (_, index) => matchId(namespace, index));
  const already = await prisma.arenaMatch.count({ where: { id: { in: planned } } });
  if (already > 0) {
    // Ratings follow from the whole set of matches in order, so a set already (even partly) there is left exactly as it is.
    summary.matches.present = already;
    summary.ratings.present = await prisma.playerRating.count({ where: { userId: { in: SHOWCASE_LEARNERS.map((learner) => idOf(learner.key)) } } });
    if (already < matchCount) log(`  warning: only ${already} of ${matchCount} showcase Arena matches exist; left as they are.`);
  } else {
    const played = await prisma.playerRating.count({ where: { userId: { in: SHOWCASE_LEARNERS.map((learner) => idOf(learner.key)) }, gamesPlayed: { gt: 0 } } });
    if (played > 0) throw new Error(`${played} showcase learner(s) already have Arena games that are not from a completed showcase run. Refusing to overwrite their ratings.`);
    const pool = options.pool ?? (await readVocabularyPool(prisma));
    const plan = planArena({
      players: SHOWCASE_LEARNERS.map((learner) => ({ userId: idOf(learner.key), skill: learner.skill, activity: learner.activity })),
      pool,
      now,
      count: matchCount,
      seed: namespace,
    });
    await prisma.$transaction(
      async (tx) => {
        for (const match of plan.matches) {
          const id = matchId(namespace, match.index);
          await tx.arenaMatch.create({
            data: {
              id,
              mode: match.mode,
              status: "FINISHED",
              rated: true,
              // The questions with their answers, exactly as the engine stores them.
              questions: match.questions as unknown as InputJsonValue,
              startedAt: match.startedAt,
              endedAt: match.endedAt,
              createdAt: match.startedAt,
              participants: {
                create: match.participants.map((participant) => ({
                  userId: participant.userId,
                  score: participant.score,
                  correct: participant.correct,
                  correctMs: participant.correctMs,
                  result: participant.result,
                  ratingBefore: participant.ratingBefore,
                  ratingAfter: participant.ratingAfter,
                })),
              },
            },
          });
          await tx.arenaAnswer.createMany({ data: match.answers.map((answer) => ({ matchId: id, userId: answer.userId, index: answer.index, choice: answer.choice, correct: answer.correct, ms: answer.ms, points: answer.points, createdAt: answer.createdAt })) });
          await tx.ratingHistory.createMany({
            data: match.participants.map((participant) => ({ userId: participant.userId, matchId: id, before: participant.ratingBefore, after: participant.ratingAfter, delta: participant.ratingAfter - participant.ratingBefore, createdAt: match.endedAt })),
          });
        }
        for (const rating of plan.ratings) {
          await tx.playerRating.upsert({
            where: { userId: rating.userId },
            create: { userId: rating.userId, rating: rating.rating, peakRating: rating.peakRating, gamesPlayed: rating.gamesPlayed, wins: rating.wins, losses: rating.losses, draws: rating.draws, updatedAt: rating.updatedAt },
            update: { rating: rating.rating, peakRating: rating.peakRating, gamesPlayed: rating.gamesPlayed, wins: rating.wins, losses: rating.losses, draws: rating.draws, updatedAt: rating.updatedAt },
          });
        }
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
    summary.matches.created = plan.matches.length;
    summary.ratings.created = plan.ratings.length;
  }

  return summary;
}

/** Authored vocabulary from published Speaking and Listening content: the same query the Arena engine uses. */
export async function readVocabularyPool(prisma: PrismaClient): Promise<VocabEntry[]> {
  const [speaking, listening] = await Promise.all([
    prisma.speakingVocabulary.findMany({ where: { question: { topic: { status: "PUBLISHED" } } }, select: { word: true, meaning: true, partOfSpeech: true, example: true } }),
    prisma.listeningVocabularyEntry.findMany({ where: { test: { status: "PUBLISHED" } }, select: { term: true, meaning: true, example: true } }),
  ]);
  return [
    ...speaking.map((row) => ({ word: row.word, meaning: row.meaning, partOfSpeech: row.partOfSpeech, example: row.example })),
    ...listening.map((row) => ({ word: row.term, meaning: row.meaning, partOfSpeech: null, example: row.example })),
  ];
}

export function describeSummary(summary: ShowcaseSummary): string[] {
  const line = (label: string, value: Counter) => `  ${label.padEnd(12)} created ${String(value.created).padStart(4)}   already present ${String(value.present).padStart(4)}`;
  return [
    line("users", summary.users),
    line("avatars", summary.avatars),
    line("tutors", summary.tutors),
    line("posts", summary.posts),
    line("comments", summary.comments),
    line("votes", summary.votes),
    line("matches", summary.matches),
    line("ratings", summary.ratings),
  ];
}
