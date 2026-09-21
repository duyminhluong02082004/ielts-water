import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { HttpExceptionFilter } from "../common/filters/http-exception.filter";
import { PrismaService } from "../prisma/prisma.service";
import { DEV_USER_HEADER } from "../auth/dev-header-user.provider";

/**
 * Behavioural proof of BE-03's vocabulary endpoints against a real PostgreSQL,
 * over real HTTP. The e2e suite stubs VocabularyService so it can run in CI
 * without a database; this is the other half — it proves the queries, the
 * ownership scoping and the cursor actually behave, which a stub cannot.
 *
 * Two learners are created so isolation is tested for real: learner B must
 * never see, read, change or delete learner A's row, and must get the same
 * 404 as for a row that does not exist.
 *
 * Requires the Compose Postgres. Usage: npm run api:check
 */

let checks = 0;

function check(name: string, ok: boolean, detail = ""): void {
  if (!ok) throw new Error(`${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
  console.log(`  ok  ${name}`);
}

type Json = Record<string, unknown>;

function errorCode(body: Json): string | undefined {
  const error = body.error;
  if (error && typeof error === "object" && "code" in error) {
    const { code } = error as { code: unknown };
    if (typeof code === "string") return code;
  }
  return undefined;
}

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.listen(0);

  const base = (await app.getUrl()).replace("[::1]", "127.0.0.1");
  const prisma = app.get(PrismaService);

  const stamp = Date.now();
  let userA: string | undefined;
  let userB: string | undefined;
  const terms = [`nocturnal-${stamp}`, `forage-${stamp}`, `solitary-${stamp}`];

  const call = async (
    method: string,
    path: string,
    { as, body }: { as?: string; body?: unknown } = {},
  ): Promise<{ status: number; json: Json }> => {
    const response = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(as ? { [DEV_USER_HEADER]: as } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, json: text ? (JSON.parse(text) as Json) : {} };
  };

  const saveBody = (term: string, skill = "READING", sourceKind?: string) => ({
    term,
    provenance: {
      skill,
      sourceKind: sourceKind ?? (skill === "READING" ? "TEACHER_LEXICON" : "MANUAL_SELECTION"),
      contentRef: { lessonId: "kakapo-demo", entryId: `lex-${term}` },
      payload: { paragraphId: "p1", startOffset: 4, endOffset: 13 },
    },
  });

  try {
    const [a, b] = await Promise.all([
      prisma.user.create({ data: { email: `api-check-a-${stamp}@example.invalid` } }),
      prisma.user.create({ data: { email: `api-check-b-${stamp}@example.invalid` } }),
    ]);
    userA = a.id;
    userB = b.id;

    // --- the seam, for real ---------------------------------------------------
    const anonymous = await call("GET", "/vocabulary");
    check("no identity header → 401 UNAUTHENTICATED", anonymous.status === 401);

    const unknownUser = await call("GET", "/vocabulary", { as: "0192f3a4-0000-7000-8000-00000000dead" });
    check("header naming a non-existent user → 401, and no user is created", unknownUser.status === 401);
    check(
      "…confirmed: that id still does not exist",
      (await prisma.user.count({ where: { id: "0192f3a4-0000-7000-8000-00000000dead" } })) === 0,
    );

    // --- save -----------------------------------------------------------------
    const saved = await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[0]) });
    check("save → 201", saved.status === 201, JSON.stringify(saved.json));
    const savedId = saved.json.id as string;
    check("…returns the term and one provenance record", saved.json.term === terms[0] && (saved.json.provenance as unknown[]).length === 1);

    // VOC-03 invariant 3: a second encounter adds provenance, it does not
    // duplicate the saved item or reset the learner's state.
    await call("PATCH", `/vocabulary/${savedId}`, { as: userA, body: { status: "LEARNING", note: "kêu ban đêm" } });
    const again = await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[0], "WRITING") });
    check("saving the same word again → same id, not a duplicate", again.json.id === savedId);
    check("…adds a second provenance record from the other skill", (again.json.provenance as unknown[]).length === 2);
    check("…and leaves the learner's status and note untouched", again.json.status === "LEARNING" && again.json.note === "kêu ban đêm");

    // Identity is the normalised form (BE-02 §2.5).
    const cased = await call("POST", "/vocabulary", { as: userA, body: saveBody(`  ${terms[0].toUpperCase()}  `) });
    check("a differently-cased, padded term resolves to the same saved item", cased.json.id === savedId);

    // RD-22B writes source: "QUICK_TRANSLATE" on a passage selection and
    // VOC-08 classifies it as its own sourceKind client-side. It must survive
    // a round trip, not collapse into MANUAL_SELECTION.
    const quick = await call("POST", "/vocabulary", {
      as: userA,
      body: saveBody(terms[0], "READING", "QUICK_TRANSLATE"),
    });
    const kinds = (quick.json.provenance as Json[]).map((p) => p.sourceKind);
    check(
      "a QUICK_TRANSLATE encounter round-trips as its own kind",
      kinds.includes("QUICK_TRANSLATE") && kinds.includes("TEACHER_LEXICON"),
      kinds.join(","),
    );

    // --- isolation between learners --------------------------------------------
    const bReads = await call("GET", `/vocabulary/${savedId}`, { as: userB });
    check("another learner reading A's item → 404, not 403", bReads.status === 404);
    check(
      "…with the same code as a non-existent id (existence is not revealed)",
      errorCode(bReads.json) === "VOCABULARY_ITEM_NOT_FOUND",
    );
    const bWrites = await call("PATCH", `/vocabulary/${savedId}`, { as: userB, body: { status: "KNOWN" } });
    check("another learner writing A's item → 404", bWrites.status === 404);
    const bDeletes = await call("DELETE", `/vocabulary/${savedId}`, { as: userB });
    check("another learner deleting A's item → 404", bDeletes.status === 404);
    const stillThere = await call("GET", `/vocabulary/${savedId}`, { as: userA });
    check("…and A's item is untouched", stillThere.status === 200 && stillThere.json.status === "LEARNING");
    const bList = await call("GET", "/vocabulary", { as: userB });
    check("another learner's list is empty", (bList.json.items as unknown[]).length === 0);

    // --- review ------------------------------------------------------------------
    const reviewed = await call("POST", `/vocabulary/${savedId}/reviews`, {
      as: userA,
      body: {
        mode: "QUICK_RECALL",
        result: "CORRECT",
        reviewedAt: new Date().toISOString(),
        schedule: {
          status: "LEARNING",
          difficulty: 3,
          nextReviewAt: new Date(Date.now() + 86_400_000).toISOString(),
          reviewIntervalDays: 1,
        },
      },
    });
    check("recording a review → 201", reviewed.status === 201);
    check("…increments reviewCount and applies the client's schedule", reviewed.json.reviewCount === 1 && reviewed.json.reviewIntervalDays === 1);
    check("…and appends exactly one log row", (await prisma.vocabularyReviewLog.count({ where: { savedItemId: savedId } })) === 1);

    // --- list, filters, cursor -----------------------------------------------------
    await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[1]) });
    await call("POST", "/vocabulary", { as: userA, body: saveBody(terms[2]) });

    const all = await call("GET", "/vocabulary", { as: userA });
    check("list returns { items, nextCursor } with all three saved words", (all.json.items as unknown[]).length === 3 && all.json.nextCursor === null);

    const dueOnly = await call("GET", "/vocabulary?dueOnly=true", { as: userA });
    check("dueOnly excludes the one scheduled for tomorrow", (dueOnly.json.items as unknown[]).length === 2);

    const learning = await call("GET", "/vocabulary?status=LEARNING", { as: userA });
    check("status filter returns only that status", (learning.json.items as unknown[]).length === 1);

    const page1 = await call("GET", "/vocabulary?limit=2", { as: userA });
    check("limit=2 returns 2 items and a cursor", (page1.json.items as unknown[]).length === 2 && typeof page1.json.nextCursor === "string");
    const page2 = await call("GET", `/vocabulary?limit=2&cursor=${encodeURIComponent(page1.json.nextCursor as string)}`, { as: userA });
    check("the cursor returns the remaining item and no further cursor", (page2.json.items as unknown[]).length === 1 && page2.json.nextCursor === null);
    const ids = [...(page1.json.items as Json[]), ...(page2.json.items as Json[])].map((i) => i.id);
    check("…with no row repeated or skipped across the two pages", new Set(ids).size === 3);

    const badCursor = await call("GET", "/vocabulary?cursor=not-a-cursor", { as: userA });
    check("a cursor this endpoint did not issue → 400 INVALID_CURSOR", badCursor.status === 400 && errorCode(badCursor.json) === "INVALID_CURSOR");

    // --- delete ---------------------------------------------------------------------
    const removed = await call("DELETE", `/vocabulary/${savedId}`, { as: userA });
    check("delete → 204", removed.status === 204);
    check("…the saved item is gone", (await call("GET", `/vocabulary/${savedId}`, { as: userA })).status === 404);
    check(
      "…but the shared VocabularyItem survives (VOC-03: identity is not one learner's to remove)",
      (await prisma.vocabularyItem.count({ where: { normalizedTerm: terms[0] } })) === 1,
    );
    // --- attempts -------------------------------------------------------------
    const startBody = (skill: string, lessonId: string) => ({
      skill,
      mode: "PRACTICE",
      contentRef: { lessonId },
      draftState: { answers: { 1: "A" }, remainingSecondsAtSave: 900 },
    });

    const started = await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") });
    check("start an attempt → 201 IN_PROGRESS", started.status === 201 && started.json.status === "IN_PROGRESS", JSON.stringify(started.json));
    const attemptId = started.json.id as string;
    check(
      "…with the draft state stored and the contentRef echoed",
      Boolean(started.json.draftState) && (started.json.contentRef as Json).lessonId === "kakapo-demo",
    );
    check("…and no responses yet", (started.json.responses as unknown[]).length === 0);

    // BE-02 §2.2 leaves draft uniqueness to BE-04, so starting the same lesson
    // again must create a second attempt rather than resume the first.
    // Asserted so that adding find-or-create later is a visible change.
    const startedTwice = await call("POST", "/attempts", { as: userA, body: startBody("READING", "kakapo-demo") });
    check("starting the same lesson again creates a separate attempt (BE-04 owns uniqueness)", startedTwice.json.id !== attemptId);
    await call("PATCH", `/attempts/${startedTwice.json.id as string}`, { as: userA, body: { status: "ABANDONED" } });

    const autosaved = await call("PATCH", `/attempts/${attemptId}`, {
      as: userA,
      body: {
        draftState: { answers: { 1: "A", 2: "C" }, remainingSecondsAtSave: 600 },
        timeSpentSeconds: 300,
      },
    });
    check("autosave replaces the draft state and records time spent", autosaved.status === 200 && autosaved.json.timeSpentSeconds === 300);
    check(
      "…and the new answers are what comes back",
      JSON.stringify((autosaved.json.draftState as Json).answers) === JSON.stringify({ 1: "A", 2: "C" }),
    );

    // Isolation, the same three ways as vocabulary.
    check("another learner reading A's attempt → 404", (await call("GET", `/attempts/${attemptId}`, { as: userB })).status === 404);
    check(
      "another learner autosaving A's attempt → 404",
      (await call("PATCH", `/attempts/${attemptId}`, { as: userB, body: { timeSpentSeconds: 1 } })).status === 404,
    );
    const bSubmits = await call("POST", `/attempts/${attemptId}/submit`, {
      as: userB,
      body: { submittedAt: new Date().toISOString(), responses: [] },
    });
    check("another learner submitting A's attempt → 404, not 403", bSubmits.status === 404 && errorCode(bSubmits.json) === "ATTEMPT_NOT_FOUND");
    check("…and A's attempt is still in progress", (await call("GET", `/attempts/${attemptId}`, { as: userA })).json.status === "IN_PROGRESS");

    // A device clock that disagrees with itself must not produce an attempt
    // handed in before it began.
    const backwards = await call("POST", `/attempts/${attemptId}/submit`, {
      as: userA,
      body: { submittedAt: "2020-01-01T00:00:00.000Z", responses: [] },
    });
    check("submittedAt before startedAt → 400, not a negative duration", backwards.status === 400 && errorCode(backwards.json) === "VALIDATION_FAILED");

    const submitBody = {
      submittedAt: new Date().toISOString(),
      timeSpentSeconds: 1800,
      score: 2,
      maxScore: 3,
      bandEstimate: 6.5,
      responses: [
        { responseType: "SELECT", questionId: 1, questionNumber: 1, userAnswer: "A", isCorrect: true, score: 1, maxScore: 1 },
        { responseType: "TEXT", questionId: 2, questionNumber: 2, userAnswer: "nocturnal", isCorrect: true, score: 1, maxScore: 1 },
        { responseType: "CHECKBOX", questionId: 3, questionNumber: 3, userAnswer: "B,C", isCorrect: false, score: 0, maxScore: 1 },
      ],
    };
    const submitted = await call("POST", `/attempts/${attemptId}/submit`, { as: userA, body: submitBody });
    check("submit → 200, not 201 (it transitions an attempt, it does not create one)", submitted.status === 200, String(submitted.status));
    check(
      "…status SUBMITTED with the score and the band the learner was shown",
      submitted.json.status === "SUBMITTED" && submitted.json.score === 2 && submitted.json.bandEstimate === 6.5,
    );
    check("…the draft state is cleared (BE-02 §2.2)", submitted.json.draftState === null);
    check(
      "…and all three answers are stored, in question order",
      (submitted.json.responses as Json[]).map((r) => r.questionNumber).join(",") === "1,2,3",
    );

    // The retry PLAT-02 §3.3 raised: the connection drops after the server
    // commits, and the client sends the same submit again.
    const resubmitted = await call("POST", `/attempts/${attemptId}/submit`, { as: userA, body: submitBody });
    check("submitting again → 200 with the same attempt, not an error", resubmitted.status === 200 && resubmitted.json.id === attemptId);
    check("…and the answers are NOT duplicated", (resubmitted.json.responses as unknown[]).length === 3);
    check(
      "…confirmed in the database: still exactly three answer rows",
      (await prisma.attemptResponse.count({ where: { attemptId } })) === 3,
    );

    const lateAutosave = await call("PATCH", `/attempts/${attemptId}`, { as: userA, body: { timeSpentSeconds: 9999 } });
    check(
      "an autosave arriving after the submit → 409 ATTEMPT_NOT_IN_PROGRESS",
      lateAutosave.status === 409 && errorCode(lateAutosave.json) === "ATTEMPT_NOT_IN_PROGRESS",
    );
    check("…and it changed nothing", (await call("GET", `/attempts/${attemptId}`, { as: userA })).json.timeSpentSeconds === 1800);

    const abandoned = await call("POST", "/attempts", { as: userA, body: startBody("WRITING", "wrt-t2-opinion-demo") });
    await call("PATCH", `/attempts/${abandoned.json.id as string}`, { as: userA, body: { status: "ABANDONED" } });
    const submitAbandoned = await call("POST", `/attempts/${abandoned.json.id as string}/submit`, {
      as: userA,
      body: { submittedAt: new Date().toISOString(), responses: [] },
    });
    check("submitting an abandoned attempt → 409", submitAbandoned.status === 409);

    // WRT-01 §7: a Writing submission is one whole-attempt ESSAY response.
    const essayAttempt = await call("POST", "/attempts", { as: userA, body: startBody("WRITING", "wrt-t2-opinion-demo") });
    const essaySubmitted = await call("POST", `/attempts/${essayAttempt.json.id as string}/submit`, {
      as: userA,
      body: {
        submittedAt: new Date().toISOString(),
        responses: [{ responseType: "ESSAY", userAnswer: "Some essay text with no question id." }],
      },
    });
    check(
      "a Writing attempt submits as one ESSAY response with no questionId",
      essaySubmitted.status === 200 && (essaySubmitted.json.responses as Json[])[0].questionId === null,
    );

    // --- list, filters, cursor --------------------------------------------------
    // Four by now: the Reading attempt that was submitted, the second Reading
    // one abandoned, the abandoned Writing one, and the Writing essay.
    const allAttempts = await call("GET", "/attempts", { as: userA });
    check(
      "list returns { items, nextCursor } with every attempt",
      (allAttempts.json.items as unknown[]).length === 4 && allAttempts.json.nextCursor === null,
      String((allAttempts.json.items as unknown[]).length),
    );

    const writingOnly = await call("GET", "/attempts?skill=WRITING", { as: userA });
    check(
      "the skill filter returns only that skill",
      (writingOnly.json.items as Json[]).every((a) => a.skill === "WRITING") &&
        (writingOnly.json.items as unknown[]).length === 2,
      String((writingOnly.json.items as unknown[]).length),
    );

    const submittedOnly = await call("GET", "/attempts?status=SUBMITTED", { as: userA });
    check("the status filter returns only submitted attempts", (submittedOnly.json.items as unknown[]).length === 2, String((submittedOnly.json.items as unknown[]).length));

    const aPage1 = await call("GET", "/attempts?limit=2", { as: userA });
    check("limit=2 returns 2 attempts and a cursor", (aPage1.json.items as unknown[]).length === 2 && typeof aPage1.json.nextCursor === "string");
    const aPage2 = await call("GET", `/attempts?limit=2&cursor=${encodeURIComponent(aPage1.json.nextCursor as string)}`, { as: userA });
    check("the cursor returns the last two and no further cursor", (aPage2.json.items as unknown[]).length === 2 && aPage2.json.nextCursor === null);
    const attemptIds = [...(aPage1.json.items as Json[]), ...(aPage2.json.items as Json[])].map((a) => a.id);
    check(
      "…with all 4 present and none repeated or skipped across the boundary",
      attemptIds.length === 4 && new Set(attemptIds).size === 4,
    );

    check("another learner's attempt list is empty", ((await call("GET", "/attempts", { as: userB })).json.items as unknown[]).length === 0);
  } finally {
    // Leave nothing behind, whatever happened above.
    for (const id of [userA, userB]) {
      if (id) await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
    await prisma.vocabularyItem
      .deleteMany({ where: { normalizedTerm: { in: terms } } })
      .catch(() => undefined);
    await app.close();
  }

  console.log(`api:check OK — ${checks} checks passed over real HTTP; fixtures deleted.`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`api:check FAILED — ${message}`);
  process.exitCode = 1;
});
