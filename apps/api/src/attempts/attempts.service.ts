import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DbNull, type InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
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
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Starts an attempt — i.e. creates the draft.
   *
   * This deliberately does **not** look for an existing `IN_PROGRESS` attempt
   * to resume. BE-02 §2.2 left draft uniqueness to BE-04 on purpose: apps/web
   * keys Reading drafts on `(lessonId, attemptMode, scopeId)` and Writing
   * drafts on `promptId`, and which of those the server should enforce — and
   * what happens when the same draft exists on two devices — is exactly
   * BE-04's question. A find-or-create here would answer it with a guess, and
   * a wrong guess silently merges two devices' drafts.
   *
   * So: every call creates an attempt. RD-01/WRT-07 hold a client-side draft
   * id until BE-04 says otherwise.
   */
  async start(userId: string, request: StartAttemptRequest): Promise<AttemptResource> {
    const created = await this.prisma.attempt.create({
      data: {
        userId,
        skill: request.skill,
        mode: request.mode,
        lessonId: request.contentRef.lessonId,
        scopeConfig: request.scopeConfig as InputJsonValue | undefined,
        draftState: request.draftState as InputJsonValue | undefined,
        startedAt: request.startedAt ? new Date(request.startedAt) : new Date(),
      },
      select: { id: true },
    });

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

    await this.prisma.attempt.update({
      where: { id },
      data: {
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

    await this.prisma.$transaction([
      this.prisma.attemptResponse.createMany({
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
      }),
      this.prisma.attempt.update({
        where: { id },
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
      }),
    ]);

    return this.getOwned(userId, id);
  }

  // --- helpers ---------------------------------------------------------------

  private async findOwned(
    userId: string,
    id: string,
  ): Promise<{ status: string; startedAt: Date }> {
    const found = await this.prisma.attempt.findFirst({
      where: { id, userId },
      select: { status: true, startedAt: true },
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
