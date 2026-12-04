import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DbNull, type InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { ContentVisibilityService } from "../content-visibility/content-visibility.service";
import { PrismaService } from "../prisma/prisma.service";
import { decodeCursor, resolveLimit, toPage, type Page } from "../common/http/pagination";
import type {
  AttemptResource,
  ListAttemptsQuery,
  StartAttemptRequest,
  SubmitAttemptRequest,
  UpdateAttemptRequest,
} from "./attempts.schema";

/**
 * Attempts, for every skill. BE-02 §2.1 settled the shape this works on: one
 * `Attempt` table discriminated by `skill`, with the per-skill parts in two
 * opaque JSON columns, and §2.2 settled that a draft *is* an attempt with
 * `status = IN_PROGRESS` rather than a second table.
 *
 * Ownership follows the vocabulary endpoints exactly: every query is scoped by
 * `userId`, and asking for someone else's attempt returns the same 404 as
 * asking for one that does not exist.
 */
@Injectable()
export class AttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: ContentVisibilityService,
  ) {}

  /**
   * Starts an attempt — i.e. creates the draft.
   *
   * **BE-04 answered the question BE-03 left open here.** BE-02 §2.2 refused
   * to guess at draft uniqueness because apps/web keys Reading drafts on
   * `(lessonId, attemptMode, scopeId)` and Writing drafts on `promptId`, and
   * baking either into the server would have put skill knowledge in a schema
   * kept deliberately skill-agnostic.
   *
   * The answer is to invert it: the **client** computes whatever makes its
   * draft unique and sends the result as one opaque `clientRef`; the server
   * enforces that it is unique per learner without knowing what is in it.
   *
   * - **With `clientRef`** this call is idempotent. A second start returns the
   *   existing attempt untouched — a retry, or a second device opening the
   *   same draft, never meant to discard what is already there.
   * - **Without it** the BE-03 behaviour is unchanged: every call creates. No
   *   existing caller has to change, and `api:check` still asserts it.
   */
  async start(userId: string, request: StartAttemptRequest): Promise<AttemptResource> {
    // BE-04: with a clientRef, this call becomes idempotent and drafts gain
    // uniqueness. The existing attempt is returned as-is rather than updated —
    // a start that arrives twice is a retry or a second device opening the
    // same draft, and in neither case did the caller mean to discard what is
    // already there. Autosave is how a draft changes; starting is not.
    if (request.clientRef) {
      const existing = await this.prisma.attempt.findUnique({
        where: { userId_clientRef: { userId, clientRef: request.clientRef } },
        select: { id: true },
      });
      if (existing) return this.getOwned(userId, existing.id);
    }

    // ADM-02: a NEW attempt on hidden, draft or archived content is refused (404/410). The idempotent
    // clientRef replay above returns the learner's existing attempt and never reaches here; saving and
    // submitting an attempt already in progress is unaffected. Drafts kept on the learner's device reach the server only at
    // submit, so an attempt begun BEFORE the hide (its startedAt) is still accepted for 24 h after it (DRAFT_GRACE_MS).
    await this.visibility.assertStartable(request.skill, request.contentRef.lessonId, request.startedAt ? new Date(request.startedAt) : undefined);

    const data = {
      userId,
      skill: request.skill,
      mode: request.mode,
      lessonId: request.contentRef.lessonId,
      clientRef: request.clientRef,
      scopeConfig: request.scopeConfig as InputJsonValue | undefined,
      draftState: request.draftState as InputJsonValue | undefined,
      startedAt: request.startedAt ? new Date(request.startedAt) : new Date(),
    };

    let created: { id: string };
    try {
      created = await this.prisma.attempt.create({ data, select: { id: true } });
    } catch (error) {
      // The unique constraint is the real guard, not the read above: two
      // devices attaching at once both pass that check. Losing the race is
      // not an error — the row the winner made is the row both wanted.
      if (request.clientRef && isUniqueViolation(error)) {
        const winner = await this.prisma.attempt.findUnique({
          where: { userId_clientRef: { userId, clientRef: request.clientRef } },
          select: { id: true },
        });
        if (winner) return this.getOwned(userId, winner.id);
      }
      throw error;
    }

    return this.getOwned(userId, created.id);
  }

  async list(userId: string, query: ListAttemptsQuery): Promise<Page<AttemptResource>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.attempt.findMany({
      where: {
        userId,
        ...(query.skill ? { skill: query.skill } : {}),
        ...(query.status ? { status: query.status } : {}),
        // Keyset on (startedAt desc, id desc) — the same pattern and the same
        // reason as the vocabulary list: starting several practice scopes in
        // the same second must not make a page boundary ambiguous.
        ...(cursor
          ? {
              OR: [
                { startedAt: { lt: new Date(cursor.sortValue) } },
                { startedAt: new Date(cursor.sortValue), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: { responses: { orderBy: { questionNumber: "asc" } } },
    });

    return toPage(rows.map(toResource), limit, (row) => ({
      id: row.id,
      sortValue: row.startedAt,
    }));
  }

  async get(userId: string, id: string): Promise<AttemptResource> {
    return this.getOwned(userId, id);
  }

  /**
   * Autosave, and the one legal non-submit transition (`ABANDONED`).
   *
   * Refuses to touch an attempt that is no longer `IN_PROGRESS`. Accepting it
   * would let `draftState` reappear on a submitted attempt, which contradicts
   * BE-02 §2.2 ("cleared on submit") — and a late autosave arriving after a
   * submit is a real sequence on a flaky connection, not a hypothetical. 409
   * rather than 404: the attempt exists and the caller may read it, so
   * pretending it is missing would send the client looking for the wrong bug.
   */
  async update(
    userId: string,
    id: string,
    request: UpdateAttemptRequest,
  ): Promise<AttemptResource> {
    const current = await this.findOwned(userId, id);
    if (current.status !== "IN_PROGRESS") {
      throw new ConflictException({
        code: "ATTEMPT_NOT_IN_PROGRESS",
        message: `The attempt is ${current.status} and can no longer be changed.`,
      });
    }

    // BE-04: optimistic concurrency. A caller that states the version it last
    // saw is refused if the draft has moved on, so a second device cannot
    // silently overwrite the first. The refusal carries the current attempt,
    // because the client needs to show the learner what they are choosing
    // between — a bare 409 would leave them with nothing to decide from.
    if (
      request.expectedDraftVersion !== undefined &&
      request.expectedDraftVersion !== current.draftVersion
    ) {
      throw new ConflictException({
        code: "DRAFT_VERSION_CONFLICT",
        message: "This draft has changed since it was last read.",
        details: { current: await this.getOwned(userId, id) },
      });
    }

    await this.prisma.attempt.update({
      where: { id },
      data: {
        // Every autosave moves it, so a stale client is detected on its next
        // write rather than at some later reconciliation.
        draftVersion: { increment: 1 },
        // `null` clears the draft; omitting the field leaves it alone. Both
        // are meaningful, so the distinction has to survive the schema.
        //
        // DbNull, not JsonNull: the two are different values in a nullable
        // Json column — DbNull is SQL NULL ("there is no draft"), JsonNull is
        // the JSON literal `null` ("the draft is the value null"). A cleared
        // draft is the absence of one.
        ...(request.draftState === undefined
          ? {}
          : { draftState: request.draftState === null ? DbNull : (request.draftState as InputJsonValue) }),
        ...(request.scopeConfig === undefined
          ? {}
          : { scopeConfig: request.scopeConfig as InputJsonValue }),
        ...(request.timeSpentSeconds === undefined
          ? {}
          : { timeSpentSeconds: request.timeSpentSeconds }),
        ...(request.status === undefined ? {} : { status: request.status }),
      },
    });

    return this.getOwned(userId, id);
  }

  /**
   * Submits: writes the answers, stamps the time and score, clears the draft.
   * One transaction, because an attempt that is `SUBMITTED` with no answers
   * attached is worse than one that failed to submit at all.
   *
   * **Submitting twice is not an error.** A second submit returns the attempt
   * exactly as the first left it and does not touch its answers. That is a
   * deliberate choice for the case PLAT-02 §3.3 raised when it required an
   * `Idempotency-Key` on POST: the connection drops after the server commits,
   * the client retries. Answering 409 there would show a learner "submit
   * failed" over work that is safely saved — and re-running the write would
   * duplicate every answer. The attempt id already makes this route
   * idempotent, so no `Idempotency-Key` is needed for it.
   *
   * A second submit carrying *different* answers is also answered with the
   * first result, unchanged: an attempt is final once submitted, and the
   * product has no "resubmit" anywhere.
   */
  async submit(
    userId: string,
    id: string,
    request: SubmitAttemptRequest,
  ): Promise<AttemptResource> {
    const current = await this.findOwned(userId, id);
    if (current.status === "SUBMITTED") return this.getOwned(userId, id);

    if (current.status === "ABANDONED") {
      throw new ConflictException({
        code: "ATTEMPT_NOT_IN_PROGRESS",
        message: "An abandoned attempt cannot be submitted.",
      });
    }

    const submittedAt = new Date(request.submittedAt);
    // Not a formality: a wrong device clock produces an attempt that was
    // handed in before it began, and that row then breaks every duration and
    // ordering read off it later.
    if (submittedAt.getTime() < current.startedAt.getTime()) {
      throw new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "Validation failed.",
        details: { fields: { submittedAt: "BEFORE_STARTED_AT" } },
      });
    }

    // The status flip is a GUARDED write (WHERE status = IN_PROGRESS) done first, inside the same transaction as the
    // responses. Two submits that race (a double click, the page's sync plus the AI page's lazy sync) can both pass the
    // read above; exactly one wins this update, the loser writes nothing and returns the finished attempt unchanged —
    // never a 500, never a second set of responses.
    const won = await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.attempt.updateMany({
        where: { id, userId, status: "IN_PROGRESS" },
        data: {
          status: "SUBMITTED",
          submittedAt,
          timeSpentSeconds: request.timeSpentSeconds,
          score: request.score,
          maxScore: request.maxScore,
          bandEstimate: request.bandEstimate,
          // BE-02 §2.2: the draft is the transient half of an attempt, and it
          // stops existing the moment the attempt is finished. DbNull for the
          // same reason as in update() — SQL NULL, not a JSON `null`.
          draftState: DbNull,
        },
      });
      if (flipped.count === 0) return false;
      await tx.attemptResponse.createMany({
        data: request.responses.map((answer) => ({
          attemptId: id,
          responseType: answer.responseType,
          questionId: answer.questionId,
          questionNumber: answer.questionNumber,
          userAnswer: answer.userAnswer,
          correctAnswerSnapshot: answer.correctAnswerSnapshot,
          isCorrect: answer.isCorrect,
          score: answer.score,
          maxScore: answer.maxScore,
          answeredAt: answer.answeredAt ? new Date(answer.answeredAt) : undefined,
        })),
      });
      return true;
    });

    if (!won) {
      // Lost the race: submitted by the other request, or abandoned in between.
      const after = await this.findOwned(userId, id);
      if (after.status === "ABANDONED") {
        throw new ConflictException({ code: "ATTEMPT_NOT_IN_PROGRESS", message: "An abandoned attempt cannot be submitted." });
      }
    }

    return this.getOwned(userId, id);
  }

  // --- helpers ---------------------------------------------------------------

  private async findOwned(
    userId: string,
    id: string,
  ): Promise<{ status: string; startedAt: Date; draftVersion: number }> {
    const found = await this.prisma.attempt.findFirst({
      where: { id, userId },
      select: { status: true, startedAt: true, draftVersion: true },
    });
    if (!found) throw notFound();
    return found;
  }

  private async getOwned(userId: string, id: string): Promise<AttemptResource> {
    const row = await this.prisma.attempt.findFirst({
      where: { id, userId },
      include: { responses: { orderBy: { questionNumber: "asc" } } },
    });
    if (!row) throw notFound();
    return toResource(row);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: "ATTEMPT_NOT_FOUND",
    message: "No attempt exists for the given id.",
  });
}

type AttemptRow = {
  id: string;
  skill: AttemptResource["skill"];
  mode: AttemptResource["mode"];
  status: AttemptResource["status"];
  lessonId: string;
  contentVersion: string | null;
  clientRef: string | null;
  draftVersion: number;
  scopeConfig: unknown;
  draftState: unknown;
  startedAt: Date;
  submittedAt: Date | null;
  timeSpentSeconds: number | null;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
  responses: {
    id: string;
    responseType: AttemptResource["responses"][number]["responseType"];
    questionId: number | null;
    questionNumber: number | null;
    userAnswer: string;
    correctAnswerSnapshot: string | null;
    isCorrect: boolean | null;
    score: number | null;
    maxScore: number | null;
    answeredAt: Date | null;
  }[];
};

function toResource(row: AttemptRow): AttemptResource {
  return {
    id: row.id,
    skill: row.skill,
    mode: row.mode,
    status: row.status,
    contentRef: { lessonId: row.lessonId, contentVersion: row.contentVersion },
    clientRef: row.clientRef,
    draftVersion: row.draftVersion,
    scopeConfig: row.scopeConfig ?? null,
    draftState: row.draftState ?? null,
    startedAt: row.startedAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    timeSpentSeconds: row.timeSpentSeconds,
    score: row.score,
    maxScore: row.maxScore,
    bandEstimate: row.bandEstimate,
    responses: row.responses.map((answer) => ({
      id: answer.id,
      responseType: answer.responseType,
      questionId: answer.questionId,
      questionNumber: answer.questionNumber,
      userAnswer: answer.userAnswer,
      correctAnswerSnapshot: answer.correctAnswerSnapshot,
      isCorrect: answer.isCorrect,
      score: answer.score,
      maxScore: answer.maxScore,
      answeredAt: answer.answeredAt?.toISOString() ?? null,
    })),
  };
}
