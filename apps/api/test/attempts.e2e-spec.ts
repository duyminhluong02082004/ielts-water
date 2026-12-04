import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser } from "../src/auth/current-user";
import { AttemptsService } from "../src/attempts/attempts.service";

// The contract the attempt endpoints promise, asserted without a database.
// The service is stubbed so these run in CI; the behavioural half — the
// transaction, the idempotent submit, the cursor — is `npm run api:check`.
//
// As with vocabulary, the seam tests come first and matter most: an endpoint
// that serves one learner another's attempt is not a defect to find later.

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-000000000001", role: "LEARNER" };

let resolvedUser: AuthenticatedUser | null = LEARNER;
const calls: { method: string; userId: string; args: unknown[] }[] = [];

function record<T>(method: string, value: T) {
  return (userId: string, ...args: unknown[]): Promise<T> => {
    calls.push({ method, userId, args });
    return Promise.resolve(value);
  };
}

const ATTEMPT = {
  id: "0192f3a4-0000-7000-8000-0000000000bb",
  skill: "READING" as const,
  mode: "PRACTICE" as const,
  status: "IN_PROGRESS" as const,
  contentRef: { lessonId: "kakapo-demo", contentVersion: null },
  clientRef: null,
  draftVersion: 0,
  scopeConfig: null,
  draftState: null,
  startedAt: "2026-09-18T00:00:00.000Z",
  submittedAt: null,
  timeSpentSeconds: null,
  score: null,
  maxScore: null,
  bandEstimate: null,
  responses: [],
};

const START_BODY = {
  skill: "READING",
  mode: "PRACTICE",
  contentRef: { lessonId: "kakapo-demo" },
};

describe("Attempt endpoints (e2e, no database)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AUTHENTICATED_USER_PROVIDER)
      .useValue({ resolve: () => Promise.resolve(resolvedUser) })
      .overrideProvider(AttemptsService)
      .useValue({
        start: record("start", ATTEMPT),
        list: record("list", { items: [ATTEMPT], nextCursor: null }),
        get: record("get", ATTEMPT),
        update: record("update", ATTEMPT),
        submit: record("submit", ATTEMPT),
      })
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  function reset() {
    resolvedUser = LEARNER;
    calls.length = 0;
  }

  // --- the auth seam ---------------------------------------------------------

  describe("the auth seam refuses what it cannot attribute", () => {
    it.each([
      ["post", "/api/v1/attempts"],
      ["get", "/api/v1/attempts"],
      ["get", "/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc"],
      ["patch", "/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc"],
      ["post", "/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit"],
    ])("%s %s → 401 UNAUTHENTICATED when no user resolves", async (method, path) => {
      reset();
      resolvedUser = null;

      const response = await (request(app.getHttpServer()) as never as Record<string, (p: string) => request.Test>)[
        method
      ](path).send({});

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: "UNAUTHENTICATED", message: expect.any(String) },
      });
      // An unauthenticated request must not reach the service at all.
      expect(calls).toHaveLength(0);
    });

    it("scopes every call to the resolved user, and offers no way to name another", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, userId: "0192f3a4-0000-7000-8000-000000000002" })
        .expect(400);

      reset();
      await request(app.getHttpServer()).post("/api/v1/attempts").send(START_BODY).expect(201);
      expect(calls[0].userId).toBe(LEARNER.id);
    });
  });

  // --- starting --------------------------------------------------------------

  describe("POST /attempts", () => {
    it("accepts a minimal start and returns the attempt", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send(START_BODY)
        .expect(201);

      expect(response.body).toEqual(ATTEMPT);
      expect(calls[0].method).toBe("start");
    });

    it("requires skill, mode and a contentRef with a lessonId", async () => {
      reset();
      const response = await request(app.getHttpServer()).post("/api/v1/attempts").send({});

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
      expect(response.body.error.details.fields).toMatchObject({
        skill: "REQUIRED",
        mode: "REQUIRED",
        contentRef: "REQUIRED",
      });
      expect(calls).toHaveLength(0);
    });

    it("rejects a lessonId sent as a bare field instead of a contentRef", async () => {
      // PLAT-02 §3.2 carries content references as a tuple. Accepting both
      // shapes would leave two spellings of the same thing on the wire.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ skill: "READING", mode: "PRACTICE", lessonId: "kakapo-demo" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("distinguishes 'you did not send it' from 'what you sent is wrong'", async () => {
      // These three took two goes to get right in ZodBodyPipe, and the
      // difference is what a client is told to go and look at. Pinned here.
      reset();
      const missingEnum = await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ mode: "PRACTICE", contentRef: { lessonId: "kakapo-demo" } });
      expect(missingEnum.body.error.details.fields.skill).toBe("REQUIRED");

      reset();
      const wrongType = await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, skill: 123 });
      expect(wrongType.body.error.details.fields.skill).toBe("INVALID");

      reset();
      const notAMember = await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, skill: "MATHS" });
      expect(notAMember.body.error.details.fields.skill).toBe("INVALID");
    });

    it("accepts a clientRef and passes it through (BE-04)", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, clientRef: "reading:kakapo-demo:PRACTICE:scope-1" })
        .expect(201);
      expect((calls[0].args[0] as { clientRef?: string }).clientRef).toBe(
        "reading:kakapo-demo:PRACTICE:scope-1",
      );
    });

    it("rejects an empty clientRef rather than treating it as absent", async () => {
      // "" and "not provided" would otherwise mean the same thing to the
      // server and different things to the client — and an empty string that
      // silently became null would quietly turn an idempotent start back into
      // a duplicating one.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, clientRef: "   " })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("bounds draftState rather than accepting unbounded client storage", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/attempts")
        .send({ ...START_BODY, draftState: { essay: "x".repeat(70_000) } });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields.draftState).toBe("INVALID");
      expect(calls).toHaveLength(0);
    });
  });

  // --- autosave --------------------------------------------------------------

  describe("PATCH /attempts/:id", () => {
    it("accepts a draftState autosave", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ draftState: { answers: { 1: "A" } }, timeSpentSeconds: 42 })
        .expect(200);
      expect(calls[0].method).toBe("update");
    });

    it("passes expectedDraftVersion through for optimistic concurrency (BE-04)", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ draftState: { answers: {} }, expectedDraftVersion: 3 })
        .expect(200);
      expect((calls[0].args[1] as { expectedDraftVersion?: number }).expectedDraftVersion).toBe(3);
    });

    it("accepts expectedDraftVersion 0 — a draft nobody has autosaved yet", async () => {
      // Guards the classic falsy-zero bug: `if (expectedDraftVersion)` would
      // skip the check entirely for a brand-new draft, which is exactly the
      // one most likely to be open on two devices at once.
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ draftState: { answers: {} }, expectedDraftVersion: 0 })
        .expect(200);
      expect((calls[0].args[1] as { expectedDraftVersion?: number }).expectedDraftVersion).toBe(0);
    });

    it("rejects a negative expectedDraftVersion", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ draftState: { answers: {} }, expectedDraftVersion: -1 })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("rejects an empty body rather than silently doing nothing", async () => {
      reset();
      const response = await request(app.getHttpServer()).patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc").send({});
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
      expect(calls).toHaveLength(0);
    });

    it("allows ABANDONED but refuses to set SUBMITTED — that is the submit route's job", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ status: "ABANDONED" })
        .expect(200);

      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ status: "SUBMITTED" })
        .expect(400);
      // Otherwise an attempt could be finished with no answers attached.
      expect(calls).toHaveLength(0);

      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ status: "IN_PROGRESS" })
        .expect(400);
      expect(calls).toHaveLength(0);
    });

    it("distinguishes clearing the draft from leaving it alone", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ draftState: null })
        .expect(200);
      expect((calls[0].args[1] as { draftState: unknown }).draftState).toBeNull();

      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc")
        .send({ timeSpentSeconds: 1 })
        .expect(200);
      expect((calls[0].args[1] as Record<string, unknown>)).not.toHaveProperty("draftState");
    });
  });

  // --- submitting ------------------------------------------------------------

  describe("POST /attempts/:id/submit", () => {
    const submitBody = {
      submittedAt: "2026-09-18T00:30:00.000Z",
      timeSpentSeconds: 1800,
      score: 32,
      maxScore: 40,
      bandEstimate: 7,
      responses: [
        { responseType: "SELECT", questionId: 1, questionNumber: 1, userAnswer: "B", isCorrect: true },
      ],
    };

    it("answers 200, not 201 — it transitions an attempt, it does not create one", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
        .send(submitBody);

      expect(response.status).toBe(200);
      expect(calls[0].method).toBe("submit");
    });

    it("requires submittedAt and a responses array", async () => {
      reset();
      const response = await request(app.getHttpServer()).post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit").send({});
      expect(response.status).toBe(400);
      expect(response.body.error.details.fields).toMatchObject({
        submittedAt: "REQUIRED",
        responses: "REQUIRED",
      });
      expect(calls).toHaveLength(0);
    });

    it("accepts an empty responses array — an unanswered attempt is still an attempt", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
        .send({ submittedAt: submitBody.submittedAt, responses: [] })
        .expect(200);
    });

    it("rejects a band estimate that is not a whole or half band", async () => {
      for (const bandEstimate of [6.3, -1, 9.5]) {
        reset();
        const response = await request(app.getHttpServer())
          .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
          .send({ ...submitBody, bandEstimate });
        expect(response.status).toBe(400);
        expect(calls).toHaveLength(0);
      }

      for (const bandEstimate of [0, 6.5, 9]) {
        reset();
        await request(app.getHttpServer())
          .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
          .send({ ...submitBody, bandEstimate })
          .expect(200);
      }
    });

    it("rejects a score above its own maximum", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
        .send({ ...submitBody, score: 41, maxScore: 40 });
      expect(response.status).toBe(400);
      expect(calls).toHaveLength(0);
    });

    it("accepts an ESSAY answer with no questionId", async () => {
      // WRT-01 §7: a Writing submission is one whole-attempt ESSAY response,
      // so a missing questionId is the normal case there, not an omission.
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc/submit")
        .send({
          submittedAt: submitBody.submittedAt,
          responses: [{ responseType: "ESSAY", userAnswer: "Some essay text." }],
        })
        .expect(200);
      expect(calls[0].method).toBe("submit");
    });
  });

  // --- response conventions (PLAT-02 §4.1) -----------------------------------

  describe("responses", () => {
    it("returns a bare object for a single attempt — no envelope", async () => {
      reset();
      const response = await request(app.getHttpServer()).get("/api/v1/attempts/0192f3a4-0000-7000-8000-0000000000cc").expect(200);
      expect(response.body).toEqual(ATTEMPT);
      expect(response.body).not.toHaveProperty("data");
    });

    it("returns { items, nextCursor } for the list", async () => {
      reset();
      const response = await request(app.getHttpServer()).get("/api/v1/attempts").expect(200);
      expect(response.body).toEqual({ items: [ATTEMPT], nextCursor: null });
    });

    it("rejects offset-style paging: only limit and cursor are accepted", async () => {
      reset();
      await request(app.getHttpServer()).get("/api/v1/attempts").query({ page: "2" }).expect(400);
      reset();
      await request(app.getHttpServer()).get("/api/v1/attempts").query({ offset: "20" }).expect(400);
      reset();
      await request(app.getHttpServer()).get("/api/v1/attempts").query({ limit: "101" }).expect(400);
    });

    it("passes the skill and status filters through to the service", async () => {
      reset();
      await request(app.getHttpServer())
        .get("/api/v1/attempts")
        .query({ limit: "10", cursor: "abc", skill: "WRITING", status: "SUBMITTED" })
        .expect(200);

      expect(calls[0].args[0]).toEqual({
        limit: 10,
        cursor: "abc",
        skill: "WRITING",
        status: "SUBMITTED",
      });
    });

    it("rejects a skill or status outside the enum", async () => {
      reset();
      await request(app.getHttpServer()).get("/api/v1/attempts").query({ skill: "reading" }).expect(400);
      reset();
      await request(app.getHttpServer()).get("/api/v1/attempts").query({ status: "DONE" }).expect(400);
    });
  });
});
