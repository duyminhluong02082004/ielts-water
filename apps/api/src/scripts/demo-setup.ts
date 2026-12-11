// Must stay the first import: it runs the guards and points DATABASE_URL at the demo database.
import { demoTarget } from "./demo-env";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { CreateBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { Client } from "pg";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";
import { AttemptsService } from "../attempts/attempts.service";
import type { StartAttemptRequest, SubmitAttemptRequest } from "../attempts/attempts.schema";
import { AuthService } from "../auth/auth.service";
import { hashPassword } from "../auth/password";
import type { AuthenticatedUser } from "../auth/current-user";
import { BookingsService } from "../bookings/bookings.service";
import { DisputesService } from "../bookings/disputes.service";
import { ReviewsService } from "../bookings/reviews.service";
import { CommunityService } from "../community/community.service";
import { NotificationsService } from "../notifications/notifications.service";
import { paymentRows, paymentSettings, releaseAt, splitAmount } from "../payments/payments.rules";
import { findReadingLesson, isReadingAnswerCorrect, type ReadingLesson } from "../reading/reading-content";
import { SelfReviewAssessmentService } from "../speaking/assessment/self-review-assessment.service";
import { createS3Client } from "../storage/s3-compatible-storage.service";
import { validateStorageEnv } from "../storage/storage.env";
import { STORAGE_SERVICE, type StorageService } from "../storage/storage.service";
import { TutorsService } from "../tutors/tutors.service";
import { VocabularyService } from "../vocabulary/vocabulary.service";
import { initialsAvatarPng } from "./demo-avatar";
import {
  ESSAY_TASK1,
  ESSAY_TASK1_SLUG,
  ESSAY_TASK2,
  ESSAY_TASK2_SLUG,
  PEOPLE,
  POSTS,
  REVIEW_COMMENTS,
  TUTORS,
  WORDS,
  type DemoPerson,
} from "./demo-content";
import { DEMO_DATABASE_NAME, describeEndpoint } from "./demo-guards";

/**
 * QA-06 — one command for a clean, repeatable demo environment.
 *
 *   1. creates the `ielts_water_demo` database if missing and applies migrations;
 *   2. runs the existing content seeds (Listening, Writing, Speaking) against it;
 *   3. removes every user and their data from the demo database, then seeds
 *      demo people and activity again — so a re-run always ends the same way.
 *
 * Only ever touches `ielts_water_demo` on localhost (see demo-guards.ts).
 * Everything created is marked as a demo: display names end in "(demo)",
 * emails are @example.test, seeded payments are marked test mode (provider "seed"). No Arena players or
 * leaderboard history are created — Arena is shown live with two learners —
 * and no AI assessment is fabricated.
 *
 * Usage: DEMO_PASSWORD=<password> npm run demo:setup
 */

const API_ROOT = path.resolve(__dirname, "../..");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const VN_OFFSET_HOURS = 7;

type Services = {
  prisma: PrismaService;
  attempts: AttemptsService;
  auth: AuthService;
  bookings: BookingsService;
  disputes: DisputesService;
  reviews: ReviewsService;
  community: CommunityService;
  notifications: NotificationsService;
  selfReviews: SelfReviewAssessmentService;
  storage: StorageService;
  tutors: TutorsService;
  vocabulary: VocabularyService;
};

type Person = DemoPerson & { id: string; authUser: AuthenticatedUser };
type People = Record<DemoPerson["key"], Person>;

const now = new Date();
const ago = (days: number, hours = 0) => new Date(now.getTime() - days * DAY - hours * HOUR);

/** The instant at which the clock in Vietnam read `hour`:`minute`, `daysAgo` days back. */
function vnTime(daysAgo: number, hour: number, minute = 0): Date {
  const local = new Date(now.getTime() + VN_OFFSET_HOURS * HOUR);
  const midnightUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysAgo);
  return new Date(midnightUtc + (hour - VN_OFFSET_HOURS) * HOUR + minute * 60_000);
}

function log(message: string): void {
  console.log(message);
}

// ---- database + content ----------------------------------------------------------

async function ensureDatabase(databaseUrl: string): Promise<void> {
  const admin = new URL(databaseUrl);
  admin.pathname = "/postgres";
  const client = new Client({ connectionString: admin.toString() });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(`Cannot reach Postgres at ${new URL(databaseUrl).host}. Is the demo-postgres container running? (${(error as Error).message})`);
  }
  try {
    const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [DEMO_DATABASE_NAME]);
    if (found.rowCount === 0) {
      // The name is the validated constant, never user input.
      await client.query(`CREATE DATABASE "${DEMO_DATABASE_NAME}"`);
      log(`  created database ${DEMO_DATABASE_NAME}`);
    } else {
      log(`  database ${DEMO_DATABASE_NAME} exists`);
    }
  } finally {
    await client.end();
  }
}

/**
 * Creates the storage bucket if it is missing (what `npm run storage:init` does), without booting the app: that
 * script runs against whatever DATABASE_URL .env holds, which here would be the development database.
 */
async function ensureBucket(): Promise<void> {
  const availability = validateStorageEnv(process.env);
  if (!availability.configured) {
    throw new Error("File storage is not configured (STORAGE_DRIVER and S3_* in apps/api/.env). Tutors are only listed in the directory with a profile picture, so the demo needs MinIO.");
  }
  const { config } = availability;
  const client = createS3Client(config);
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
    log(`  storage bucket "${config.bucket}" exists (${describeEndpoint(config.endpoint)})`);
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    const name = (error as { name?: string }).name;
    if (status !== 404 && name !== "NotFound" && name !== "NoSuchBucket") {
      throw new Error(`MinIO is not reachable at ${describeEndpoint(config.endpoint)} or the credentials are wrong (${(error as Error).message}). Start the demo-minio container.`);
    }
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
    log(`  created storage bucket "${config.bucket}" (${describeEndpoint(config.endpoint)})`);
  } finally {
    client.destroy();
  }
}

function runNode(label: string, args: string[]): void {
  log(`> ${label}`);
  const result = spawnSync(process.execPath, args, { cwd: API_ROOT, env: process.env, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${label} failed (exit code ${result.status ?? "none"}).`);
}

function migrateAndSeedContent(): void {
  const prismaCli = require.resolve("prisma/build/index.js");
  runNode("prisma migrate deploy", [prismaCli, "migrate", "deploy", "--config", "prisma7.config.ts"]);
  for (const seed of ["seed-listening", "seed-writing", "seed-speaking"]) {
    runNode(seed, [path.join(__dirname, `${seed}.js`)]);
  }
}

// ---- reset -----------------------------------------------------------------------

async function probeStorage(storage: StorageService): Promise<void> {
  if (!storage.isConfigured) {
    throw new Error("File storage is not configured (STORAGE_DRIVER and S3_* in apps/api/.env). Tutors are only listed in the directory with a profile picture, so the demo needs MinIO.");
  }
  try {
    const key = `demo-probe/${randomUUID()}.txt`;
    await storage.put(key, Buffer.from("probe"), "text/plain");
    await storage.delete(key);
  } catch (error) {
    throw new Error(`MinIO is not reachable or the bucket is missing (${(error as Error).message}). Start the demo-minio container and run "npm run demo:setup" again (it creates the bucket); tutors are only listed with a profile picture.`);
  }
}

async function resetDemoData(prisma: PrismaService, storage: StorageService): Promise<void> {
  const [{ current_database: database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
  if (database !== DEMO_DATABASE_NAME) throw new Error(`Connected to "${database}", not "${DEMO_DATABASE_NAME}". Nothing was changed.`);

  // Stored files that belong to rows about to be deleted: only keys read from this database, never a listing by prefix.
  const [pictures, recordings, documents] = await Promise.all([
    prisma.user.findMany({ where: { avatarKey: { not: null } }, select: { avatarKey: true } }),
    prisma.speakingRecording.findMany({ select: { storageKey: true } }),
    prisma.tutorDocument.findMany({ select: { storageKey: true } }),
  ]);
  const keys = [...pictures.map((row) => row.avatarKey), ...recordings.map((row) => row.storageKey), ...documents.map((row) => row.storageKey)];
  for (const key of keys) {
    if (key) await storage.delete(key).catch(() => undefined);
  }

  // The ledger is append-only by a database trigger. Inside one transaction (so a failure puts the trigger back)
  // the trigger is switched off, the ledger is cleared, and it is switched back on — in this database only.
  await prisma.$transaction([
    prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" DISABLE TRIGGER "LedgerEntry_append_only"`),
    prisma.ledgerEntry.deleteMany({}),
    prisma.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" ENABLE TRIGGER "LedgerEntry_append_only"`),
  ]);
  await prisma.paymentEvent.deleteMany({});
  await prisma.premiumGrant.deleteMany({}); // PREM-01: restricts deleting its order
  await prisma.aiCoachNote.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.arenaMatch.deleteMany({});
  await prisma.auditLog.deleteMany({});
  const removed = await prisma.user.deleteMany({}); // sessions, attempts, posts, bookings, notifications ... cascade
  log(`  reset: removed ${removed.count} user(s) and their data from ${DEMO_DATABASE_NAME}`);
}

// ---- people ----------------------------------------------------------------------

async function createPeople(s: Services, password: string): Promise<People> {
  const entries: [DemoPerson["key"], Person][] = [];
  for (const person of PEOPLE) {
    const user = await s.prisma.user.create({
      data: {
        email: person.email,
        displayName: person.displayName,
        role: person.role,
        passwordHash: await hashPassword(password),
        emailVerified: true,
        createdAt: ago(person.joinedDaysAgo),
      },
    });
    entries.push([person.key, { ...person, id: user.id, authUser: { id: user.id, role: person.role } }]);
  }
  return Object.fromEntries(entries) as People;
}

async function createAvatars(s: Services, people: People): Promise<void> {
  const tutorKeys = new Set<DemoPerson["key"]>(TUTORS.map((tutor) => tutor.key));
  for (const person of Object.values(people)) {
    const bytes = initialsAvatarPng(person.initials, person.avatar.top, person.avatar.bottom);
    try {
      await s.auth.setAvatar(person.id, { buffer: bytes, size: bytes.length });
    } catch (error) {
      if (tutorKeys.has(person.key)) throw new Error(`Could not store the profile picture of ${person.displayName}: ${(error as Error).message}`);
      console.warn(`  warning: no profile picture for ${person.displayName} (${(error as Error).message})`);
    }
  }
  log(`  profile pictures stored in MinIO for ${Object.keys(people).length} accounts`);
}

// ---- attempts --------------------------------------------------------------------

/** A wrong answer that looks like a real slip: another letter, a changed digit, a misspelling. */
function plausibleWrong(correct: string, options: string[] = []): string {
  const upper = correct.trim().toUpperCase();
  if (["TRUE", "FALSE", "NOT GIVEN"].includes(upper)) {
    const choices = ["TRUE", "FALSE", "NOT GIVEN"].filter((choice) => choice !== upper);
    return choices[correct.length % choices.length];
  }
  const otherOption = options.find((option) => option.trim().toLowerCase() !== correct.trim().toLowerCase());
  if (options.length > 1 && otherOption) return otherOption;
  if (/^[A-H]$/.test(upper)) return upper === "A" ? "B" : "A";
  if (/\d/.test(correct)) return correct.replace(/\d(?!.*\d)/, (digit) => String((Number(digit) + 1) % 10));
  return correct.length > 4 ? correct.slice(0, -1) : `${correct}s`;
}

/** Indexes (0-based) that should be answered wrongly: `wrong` of them, spread evenly. */
function wrongIndexes(total: number, wrong: number): Set<number> {
  return new Set(Array.from({ length: wrong }, (_, step) => Math.floor(((step + 0.5) * total) / wrong)));
}

async function submit(
  s: Services,
  userId: string,
  input: { skill: StartAttemptRequest["skill"]; mode: StartAttemptRequest["mode"]; lessonId: string; startedAt: Date; minutes: number; clientRef?: string; scopeConfig?: Record<string, unknown> } & Partial<Pick<SubmitAttemptRequest, "score" | "maxScore" | "bandEstimate" | "responses">>,
): Promise<string> {
  const started = await s.attempts.start(userId, {
    skill: input.skill,
    mode: input.mode,
    contentRef: { lessonId: input.lessonId },
    startedAt: input.startedAt.toISOString(),
    ...(input.clientRef ? { clientRef: input.clientRef } : {}),
    ...(input.scopeConfig ? { scopeConfig: input.scopeConfig } : {}),
  });
  const finishedAt = new Date(input.startedAt.getTime() + input.minutes * 60_000);
  await s.attempts.submit(userId, started.id, {
    submittedAt: finishedAt.toISOString(),
    timeSpentSeconds: input.minutes * 60,
    ...(input.score !== undefined ? { score: input.score } : {}),
    ...(input.maxScore !== undefined ? { maxScore: input.maxScore } : {}),
    ...(input.bandEstimate !== undefined ? { bandEstimate: input.bandEstimate } : {}),
    responses: input.responses ?? [],
  });
  return started.id;
}

const LISTENING_BANDS: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [7, 3.5], [5, 3], [3, 2.5], [0, 2]];
// Mirrors apps/web/src/lib/listening-exam/listeningBandScore.ts (full 40-question tests only).
const listeningBand = (correct: number, total: number) => (total === 40 ? LISTENING_BANDS.find(([min]) => correct >= min)?.[1] : undefined);

async function listeningAttempt(s: Services, userId: string, input: { slug: string; section?: number; wrong: number; startedAt: Date; minutes: number }): Promise<string> {
  const test = await s.prisma.listeningTest.findUnique({ where: { slug: input.slug }, include: { sections: { orderBy: { sectionNumber: "asc" }, include: { questions: { orderBy: { questionNumber: "asc" } } } } } });
  if (!test) throw new Error(`Listening test "${input.slug}" is not in the database; did the content seed run?`);
  const sections = input.section ? test.sections.filter((section) => section.sectionNumber === input.section) : test.sections;
  const questions = sections.flatMap((section) => section.questions);
  if (questions.length === 0) throw new Error(`Listening test "${input.slug}" has no questions for the requested part.`);
  const wrong = wrongIndexes(questions.length, input.wrong);
  const responses: SubmitAttemptRequest["responses"] = questions.map((question, index) => {
    const isCorrect = !wrong.has(index);
    return {
      responseType: question.questionType === "MULTIPLE_CHOICE" || question.questionType === "MATCHING" ? "SELECT" : "TEXT",
      questionId: question.questionNumber,
      questionNumber: question.questionNumber,
      userAnswer: isCorrect ? question.correctAnswer : plausibleWrong(question.correctAnswer),
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect,
      score: isCorrect ? 1 : 0,
      maxScore: 1,
    };
  });
  const score = questions.length - input.wrong;
  return submit(s, userId, {
    skill: "LISTENING",
    mode: "PRACTICE",
    lessonId: input.section ? `${input.slug}:section-${input.section}` : input.slug,
    startedAt: input.startedAt,
    minutes: input.minutes,
    score,
    maxScore: questions.length,
    bandEstimate: input.section ? undefined : listeningBand(score, questions.length),
    responses,
  });
}

/** The same shape apps/web's syncReadingAttempt sends: the browser attempt id is the clientRef. */
async function readingAttempt(s: Services, userId: string, input: { slug: string; mode: "EXAM" | "PRACTICE"; wrong: number; startedAt: Date; minutes: number }): Promise<void> {
  const lesson: ReadingLesson | null = findReadingLesson(input.slug);
  if (!lesson) throw new Error(`Reading lesson "${input.slug}" is not in reading-content.json.`);
  const wrong = wrongIndexes(lesson.questions.length, input.wrong);
  const responses: SubmitAttemptRequest["responses"] = lesson.questions.map((question, index) => {
    const userAnswer = wrong.has(index) ? plausibleWrong(question.correctAnswer, question.options.length > 0 ? question.options : question.groupOptions.map((option) => option.value)) : question.correctAnswer;
    return {
      responseType: question.options.length > 0 || /TRUE_FALSE|MATCHING|MULTIPLE/.test(question.questionType) ? "SELECT" : "TEXT",
      questionId: question.id,
      questionNumber: question.questionNumber,
      userAnswer,
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect: isReadingAnswerCorrect(userAnswer, question.correctAnswer),
    };
  });
  const score = responses.filter((response) => response.isCorrect).length;
  await submit(s, userId, {
    skill: "READING",
    mode: input.mode,
    lessonId: input.slug,
    clientRef: `demo-reading-${input.slug}-${input.startedAt.getTime()}`,
    startedAt: input.startedAt,
    minutes: input.minutes,
    score,
    maxScore: lesson.questions.length,
    responses,
  });
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

async function writingAttempt(s: Services, userId: string, input: { slug: string; essay: string; minimumWords: number; startedAt: Date; minutes: number; timed?: boolean }): Promise<void> {
  const task = await s.prisma.writingTask.findUnique({ where: { slug: input.slug }, select: { minimumWords: true } });
  if (!task) throw new Error(`Writing task "${input.slug}" is not in the database; did the content seed run?`);
  if (countWords(input.essay) < task.minimumWords) throw new Error(`The demo essay for ${input.slug} has ${countWords(input.essay)} words; the task needs ${task.minimumWords}.`);
  await submit(s, userId, {
    skill: "WRITING",
    mode: "PRACTICE",
    lessonId: input.slug,
    startedAt: input.startedAt,
    minutes: input.minutes,
    ...(input.timed ? { scopeConfig: { mode: "TIMED" } } : {}),
    responses: [{ responseType: "ESSAY", userAnswer: input.essay }],
  });
}

async function speakingAttempt(s: Services, userId: string, input: { slug: string; startedAt: Date; minutes: number; notes: string }): Promise<void> {
  const topic = await s.prisma.speakingTopic.findUnique({ where: { slug: input.slug }, select: { slug: true } });
  if (!topic) throw new Error(`Speaking topic "${input.slug}" is not in the database; did the content seed run?`);
  const attemptId = await submit(s, userId, { skill: "SPEAKING", mode: "PRACTICE", lessonId: input.slug, startedAt: input.startedAt, minutes: input.minutes });
  // The learner's own rating of the session; the demo has no recordings, so there is no score to show.
  await s.selfReviews.save(userId, attemptId, { fluency: "FAIR", vocabulary: "GOOD", grammar: "FAIR", pronunciation: "GOOD", confidence: "FAIR" }, input.notes);
}

async function seedAttempts(s: Services, learner: Person): Promise<void> {
  const id = learner.id;
  // One counted activity per day for 12 days (Speaking without recordings does not count towards the streak, so it shares days with another skill).
  await readingAttempt(s, id, { slug: "urban-farming-demo", mode: "PRACTICE", wrong: 4, startedAt: vnTime(11, 20), minutes: 24 });
  await listeningAttempt(s, id, { slug: "airport-transfer-booking", section: 1, wrong: 3, startedAt: vnTime(10, 21), minutes: 9 });
  await writingAttempt(s, id, { slug: ESSAY_TASK2_SLUG, essay: ESSAY_TASK2, minimumWords: 250, startedAt: vnTime(9, 20, 30), minutes: 47, timed: true });
  await readingAttempt(s, id, { slug: "urban-noise-demo", mode: "PRACTICE", wrong: 3, startedAt: vnTime(8, 21), minutes: 22 });
  await listeningAttempt(s, id, { slug: "student-housing-application", wrong: 16, startedAt: vnTime(7, 20), minutes: 38 });
  await readingAttempt(s, id, { slug: "expertise-practice-demo", mode: "EXAM", wrong: 4, startedAt: vnTime(5, 21), minutes: 27 });
  await listeningAttempt(s, id, { slug: "campus-shuttle-service", section: 3, wrong: 3, startedAt: vnTime(6, 19), minutes: 10 });
  await listeningAttempt(s, id, { slug: "university-course-enquiry", section: 2, wrong: 2, startedAt: vnTime(4, 20), minutes: 10 });
  await writingAttempt(s, id, { slug: ESSAY_TASK1_SLUG, essay: ESSAY_TASK1, minimumWords: 150, startedAt: vnTime(3, 20, 15), minutes: 27 });
  await readingAttempt(s, id, { slug: "complete-ielts-reading-exam", mode: "EXAM", wrong: 11, startedAt: vnTime(2, 19), minutes: 58 });
  await listeningAttempt(s, id, { slug: "community-centre-enrolment", wrong: 11, startedAt: vnTime(1, 20), minutes: 36 });
  // Today's activity must fall on today's date in Vietnam even just after midnight (otherwise the streak would be 11).
  const todayStart = new Date(Math.max(now.getTime() - 2 * HOUR, vnTime(0, 0).getTime() + 60_000));
  const todayMinutes = Math.max(1, Math.min(11, Math.floor((now.getTime() - todayStart.getTime()) / 60_000) - 1));
  await listeningAttempt(s, id, { slug: "library-tech-orientation", section: 1, wrong: 2, startedAt: todayStart, minutes: todayMinutes });
  await speakingAttempt(s, id, { slug: "spk-p1-hobbies", startedAt: vnTime(6, 20), minutes: 12, notes: "Trả lời được nhưng còn ngập ngừng ở câu hỏi về sở thích cũ. Cần chuẩn bị thêm từ vựng." });
  await speakingAttempt(s, id, { slug: "spk-p2-favourite-cafe", startedAt: vnTime(4, 21, 30), minutes: 14, notes: "Nói được khoảng 1 phút rưỡi, thiếu phần kể kỷ niệm. Lần sau thử cấu trúc 4 bước." });
  log("  attempts: 4 Reading, 6 Listening, 2 Writing, 2 Speaking (submitted for the main learner)");
}

// ---- vocabulary ---------------------------------------------------------------------

async function seedVocabulary(s: Services, learner: Person): Promise<number> {
  let due = 0;
  let index = 0;
  for (const word of WORDS) {
    const nextReviewAt = new Date(now.getTime() + word.dueInDays * DAY - (word.dueInDays <= 0 ? HOUR : 0));
    const lastReviewedAt = word.reviewCount > 0 ? ago(3 + (index % 3)) : null;
    const saved = ago(4 + (index % 8));
    const saveResult = await s.vocabulary.save(learner.id, {
      term: word.term,
      clientItemId: `demo-word-${word.term.replace(/\s+/g, "-")}`,
      savedAt: saved.toISOString(),
      provenance: {
        skill: word.skill,
        sourceKind: "MANUAL_SELECTION",
        contentRef: { lessonId: word.lessonId },
        payload: { translation: word.meaningVi, contextSentence: word.context, lessonTitle: word.lessonTitle },
        encounteredAt: saved.toISOString(),
      },
      initialReviewState: {
        status: word.status,
        difficulty: 3,
        reviewCount: word.reviewCount,
        correctCount: word.correctCount,
        wrongCount: word.wrongCount,
        lastReviewedAt: lastReviewedAt?.toISOString() ?? null,
        nextReviewAt: nextReviewAt.toISOString(),
        reviewIntervalDays: lastReviewedAt ? Math.max(1, Math.min(365, Math.round((nextReviewAt.getTime() - lastReviewedAt.getTime()) / DAY))) : null,
      },
    });
    if (word.favorite) await s.vocabulary.update(learner.id, saveResult.id, { isFavorite: true });
    if (nextReviewAt.getTime() <= now.getTime() && word.status !== "KNOWN") due += 1;
    index += 1;
  }
  log(`  vocabulary: ${WORDS.length} saved words, ${due} due for review`);
  return due;
}

// ---- community -----------------------------------------------------------------------

async function seedCommunity(s: Services, people: People): Promise<void> {
  let comments = 0;
  for (const post of POSTS) {
    const author = people[post.by];
    const created = await s.community.create(author.authUser, { type: post.type, title: post.title, body: post.body, tags: post.tags, visibility: "PUBLIC" });
    const postedAt = ago(post.daysAgo, post.daysAgo === 0 ? 3 : 0);

    for (const voter of post.upvotedBy) await s.community.votePost(people[voter].authUser, created.id, 1);
    for (const voter of post.downvotedBy ?? []) await s.community.votePost(people[voter].authUser, created.id, -1);

    const commentIds: string[] = [];
    let lastActivity = postedAt;
    for (const comment of post.comments) {
      const made = await s.community.createComment(people[comment.by].authUser, created.id, {
        body: comment.body,
        ...(comment.replyTo !== undefined ? { parentId: commentIds[comment.replyTo] } : {}),
      });
      commentIds.push(made.id);
      for (const voter of comment.upvotedBy ?? []) await s.community.voteComment(people[voter].authUser, made.id, 1);
      const at = new Date(postedAt.getTime() + comment.afterHours * HOUR);
      await s.prisma.comment.update({ where: { id: made.id }, data: { createdAt: at } });
      if (at > lastActivity) lastActivity = at;
      comments += 1;
    }
    await s.prisma.post.update({ where: { id: created.id }, data: { createdAt: postedAt, lastActivityAt: lastActivity } });
  }
  log(`  community: ${POSTS.length} posts, ${comments} comments, with votes and tags`);
}

// ---- tutors, bookings, payments --------------------------------------------------------

async function seedTutors(s: Services, people: People): Promise<Record<string, string>> {
  const profileIds: Record<string, string> = {};
  const admin = people.admin.authUser;
  for (const tutor of TUTORS) {
    const person = people[tutor.key];
    await s.tutors.updateMine(person.authUser, {
      headline: tutor.headline,
      bio: tutor.bio,
      specialties: tutor.specialties,
      ieltsOverall: tutor.ieltsOverall,
      teachingYears: tutor.teachingYears,
      languages: ["Tiếng Việt", "English"],
      hourlyRateVnd: tutor.hourlyRateVnd,
    });
    // The development identity check, completed the way its simulated page does (recorded as test data).
    const started = await s.tutors.startIdentity(person.authUser, "http://localhost:3000/tutors/apply");
    const reference = new URL(started.redirectUrl).searchParams.get("ref");
    if (!reference) throw new Error("The mock identity provider returned no reference.");
    await s.tutors.completeTestIdentity(person.authUser, reference, "VERIFIED");

    const profile = await s.prisma.tutorProfile.findUniqueOrThrow({ where: { userId: person.id }, select: { id: true } });
    profileIds[tutor.key] = profile.id;
    await s.prisma.tutorProfile.update({ where: { id: profile.id }, data: { status: "SUBMITTED", submittedAt: ago(tutor.key === "applicant" ? 1 : 12) } });

    if (tutor.key === "applicant") continue; // stays in the review queue for the live demo
    await s.tutors.review(admin, profile.id, "APPROVE", "Tài khoản demo: hồ sơ mẫu dùng cho buổi bảo vệ, không phải người thật.", { photoClearFace: true, ieltsResultMatches: true, videoInterviewed: true });
    await s.bookings.setAvailability(person.authUser, tutor.availability);
  }
  log(`  tutors: ${TUTORS.length - 1} approved with availability, 1 application waiting in the review queue`);
  return profileIds;
}

/**
 * A paid lesson written directly to the database (PAY-06: the payment mock is gone, so no provider is involved):
 * the booking, the order, the payment event and the balanced ledger rows exactly as PaymentsService writes them
 * when a signed webhook arrives. Marked provider "seed" and test mode, so the money is never mistaken for real
 * and the ledger keeps it apart. (The booking API only offers future slots and needs a live provider.)
 */
async function seedPaidLesson(
  s: Services,
  input: { learner: Person; tutorProfileId: string; startsAt: Date; released: boolean; status?: "COMPLETED" | "CONFIRMED"; paidAt?: Date; note?: string },
): Promise<string> {
  const settings = paymentSettings(process.env);
  const profile = await s.prisma.tutorProfile.findUniqueOrThrow({ where: { id: input.tutorProfileId }, select: { hourlyRateVnd: true } });
  if (!profile.hourlyRateVnd) throw new Error("A demo tutor has no hourly rate.");
  const split = splitAmount(profile.hourlyRateVnd, settings.commissionBps);
  const endsAt = new Date(input.startsAt.getTime() + HOUR);
  const paidAt = input.paidAt ?? new Date(input.startsAt.getTime() - 2 * DAY);
  const reference = `seed_${randomUUID()}`;

  const booking = await s.prisma.booking.create({
    data: { tutorProfileId: input.tutorProfileId, learnerId: input.learner.id, startsAt: input.startsAt, endsAt, status: input.status ?? "COMPLETED", note: input.note ?? null, createdAt: new Date(paidAt.getTime() - 5 * 60_000) },
  });
  const order = await s.prisma.order.create({
    data: {
      bookingId: booking.id,
      learnerId: input.learner.id,
      tutorProfileId: input.tutorProfileId,
      ...split,
      status: "PAID",
      provider: "seed",
      providerReference: reference,
      testMode: true,
      expiresAt: new Date(paidAt.getTime() + settings.holdMinutes * 60_000),
      paidAt,
      releasedAt: input.released ? releaseAt(endsAt, settings.payoutHoldHours) : null,
      createdAt: new Date(paidAt.getTime() - 5 * 60_000),
    },
  });
  await s.prisma.ledgerEntry.createMany({
    data: paymentRows(split).map((row) => ({ orderId: order.id, account: row.account, type: row.type, amountVnd: row.amountVnd, tutorProfileId: input.tutorProfileId, testMode: true, createdAt: paidAt })),
  });
  const eventId = `evt_${randomUUID()}`;
  await s.prisma.paymentEvent.create({
    data: { provider: "seed", eventId, orderId: order.id, type: "PAID", payload: { eventId, reference, type: "PAID", amountVnd: split.amountVnd }, receivedAt: paidAt },
  });
  return booking.id;
}

async function reviewLesson(s: Services, learner: Person, bookingId: string, rating: number, comment: string): Promise<void> {
  const review = await s.reviews.create(learner.authUser, bookingId, rating, comment);
  const booking = await s.prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { endsAt: true } });
  await s.prisma.tutorReview.update({ where: { id: review.id }, data: { createdAt: new Date(booking.endsAt.getTime() + 3 * HOUR) } });
}

async function seedBookings(s: Services, people: People, profiles: Record<string, string>): Promise<void> {
  const { learner, learner2 } = people;
  const holdHours = paymentSettings(process.env).payoutHoldHours;
  // A paid-out lesson must be old enough that its release time (end + hold) has passed, whatever PAYOUT_HOLD_HOURS is.
  const releasedDaysAgo = (days: number) => Math.max(days, Math.ceil(holdHours / 24) + 2);

  // 1. Finished, paid out, and reviewed.
  const done = await seedPaidLesson(s, { learner, tutorProfileId: profiles.tutorWriting, startsAt: vnTime(releasedDaysAgo(3), 19), released: true, note: "Mình muốn được góp ý bài Writing Task 2 về chủ đề ứng dụng học ngoại ngữ." });
  await reviewLesson(s, learner, done, 5, REVIEW_COMMENTS.tutorWritingByLearner);
  const speaking = await seedPaidLesson(s, { learner: learner2, tutorProfileId: profiles.tutorSpeaking, startsAt: vnTime(releasedDaysAgo(5), 18), released: true });
  await reviewLesson(s, learner2, speaking, 5, REVIEW_COMMENTS.tutorSpeakingByLearner2);
  const allround = await seedPaidLesson(s, { learner: learner2, tutorProfileId: profiles.tutorAllround, startsAt: vnTime(releasedDaysAgo(8), 20), released: true });
  await reviewLesson(s, learner2, allround, 4, REVIEW_COMMENTS.tutorAllroundByLearner2);
  const allround2 = await seedPaidLesson(s, { learner, tutorProfileId: profiles.tutorAllround, startsAt: vnTime(releasedDaysAgo(10), 20), released: true });
  await reviewLesson(s, learner, allround2, 5, REVIEW_COMMENTS.tutorAllroundByLearner);

  // The lesson ended a few hours ago, but always inside the report window (end + hold), however short the hold is.
  const endedAgo = Math.min(4 * HOUR, (holdHours * HOUR) / 2);
  const disputeStart = new Date(Math.floor((now.getTime() - endedAgo - HOUR) / (15 * 60_000)) * 15 * 60_000);

  // 2. A lesson that ended a few hours ago, paid, with the learner's report waiting for an admin.
  const cutShort = await seedPaidLesson(s, { learner, tutorProfileId: profiles.tutorSpeaking, startsAt: disputeStart, released: false, note: "Luyện Speaking Part 2 và Part 3." });
  await s.disputes.open(learner.authUser, cutShort, "LESSON_CUT_SHORT", "Buổi học kết thúc sau khoảng 35 phút thay vì 60 phút như đã đặt. Mình muốn được xem xét hoàn tiền phần thời gian còn thiếu.");

  // 3. An upcoming lesson, confirmed and paid (seeded directly: a live payment needs payOS, see docs/demo/README.md).
  const open = await s.bookings.slots(profiles.tutorWriting);
  const slot = open.slots.find((candidate) => new Date(candidate.startsAt).getTime() >= now.getTime() + 26 * HOUR);
  if (!slot) throw new Error("The Writing tutor has no open slot more than 26 hours ahead; check the availability.");
  const upcomingId = await seedPaidLesson(s, { learner, tutorProfileId: profiles.tutorWriting, startsAt: new Date(slot.startsAt), released: false, status: "CONFIRMED", paidAt: new Date(now.getTime() - HOUR), note: "Mình muốn được góp ý bài Writing Task 1 (biểu đồ tròn)." });
  // The same two notifications the real confirmation sends.
  const tutorOwner = await s.prisma.tutorProfile.findUniqueOrThrow({ where: { id: profiles.tutorWriting }, select: { userId: true } });
  const confirmed = { bookingId: upcomingId, startsAt: slot.startsAt };
  await s.notifications.notify({ userId: learner.id, category: "REQUESTED", kind: "booking.confirmed", payload: { ...confirmed, role: "LEARNER" } });
  await s.notifications.notify({ userId: tutorOwner.userId, category: "REQUESTED", kind: "booking.confirmed", payload: { ...confirmed, role: "TUTOR" } });
  log(`  bookings: 4 finished and reviewed lessons, 1 upcoming confirmed lesson (${slot.startsAt}), 1 finished lesson with an open report`);
}

// ---- notifications --------------------------------------------------------------------

async function seedNotifications(s: Services, learner: Person, due: number): Promise<void> {
  await s.notifications.notify({ userId: learner.id, category: "PRODUCT", kind: "vocabulary.due", payload: { count: due } });
  const count = await s.prisma.notification.count({ where: { userId: learner.id } });
  log(`  notifications: ${count} for the main learner (more arrive from comments, bookings and reviews)`);
}

// ---- main -------------------------------------------------------------------------------

async function main(): Promise<void> {
  log(`demo:setup — target ${DEMO_DATABASE_NAME} on ${new URL(demoTarget.databaseUrl).host}`);
  await ensureBucket();
  await ensureDatabase(demoTarget.databaseUrl);
  migrateAndSeedContent();

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const get = <T>(token: new (...args: never[]) => T): T => app.get(token, { strict: false });
    const s: Services = {
      prisma: get(PrismaService),
      attempts: get(AttemptsService),
      auth: get(AuthService),
      bookings: get(BookingsService),
      disputes: get(DisputesService),
      reviews: get(ReviewsService),
      community: get(CommunityService),
      notifications: get(NotificationsService),
      selfReviews: get(SelfReviewAssessmentService),
      storage: app.get<StorageService>(STORAGE_SERVICE, { strict: false }),
      tutors: get(TutorsService),
      vocabulary: get(VocabularyService),
    };

    log("> resetting and seeding demo people and activity");
    await probeStorage(s.storage);
    await resetDemoData(s.prisma, s.storage);
    const people = await createPeople(s, demoTarget.password);
    await createAvatars(s, people);
    const profiles = await seedTutors(s, people);
    await seedAttempts(s, people.learner);
    const due = await seedVocabulary(s, people.learner);
    await seedCommunity(s, people);
    await seedBookings(s, people, profiles);
    await seedNotifications(s, people.learner, due);

    log("");
    log("Demo accounts (password: the DEMO_PASSWORD you set):");
    for (const person of PEOPLE) log(`  ${person.email.padEnd(36)} ${person.displayName}`);
  } finally {
    await app.close();
  }
  log("demo:setup OK");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`demo:setup FAILED — ${message}`);
  process.exitCode = 1;
});
