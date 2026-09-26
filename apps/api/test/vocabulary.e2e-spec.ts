import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { AUTHENTICATED_USER_PROVIDER, type AuthenticatedUser } from "../src/auth/current-user";
import { VocabularyService } from "../src/vocabulary/vocabulary.service";

// The contract the vocabulary endpoints promise, asserted without a database:
// the auth seam, the PLAT-02 request/response conventions, and the error
// envelope. The service is stubbed so these run in CI; the behavioural proof
// against real tables is `npm run db:model-check` and BE-02's migration.
//
// The seam tests are the ones that matter most. An endpoint that serves one
// learner another's rows is not a bug you find later — so "no user resolved
// means 401, always" is asserted directly rather than assumed from reading
// the guard.

const LEARNER: AuthenticatedUser = { id: "0192f3a4-0000-7000-8000-000000000001", role: "LEARNER" };

let resolvedUser: AuthenticatedUser | null = LEARNER;
const calls: { method: string; userId: string; args: unknown[] }[] = [];

function record<T>(method: string, value: T) {
  return (userId: string, ...args: unknown[]): Promise<T> => {
    calls.push({ method, userId, args });
    return Promise.resolve(value);
  };
}

const SAVED = {
  id: "0192f3a4-0000-7000-8000-0000000000aa",
  term: "nocturnal",
  clientItemId: "0192f3a4-0000-7000-8000-0000000000aa",
  status: "NEW" as const,
  difficulty: 3,
  note: null,
  isFavorite: false,
  reviewCount: 0,
  correctCount: 0,
  wrongCount: 0,
  lastReviewedAt: null,
  nextReviewAt: null,
  reviewIntervalDays: null,
  savedAt: "2026-09-16T00:00:00.000Z",
  provenance: [],
};

describe("Vocabulary endpoints (e2e, no database)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AUTHENTICATED_USER_PROVIDER)
      .useValue({ resolve: () => Promise.resolve(resolvedUser) })
      .overrideProvider(VocabularyService)
      .useValue({
        save: record("save", SAVED),
        list: record("list", { items: [SAVED], nextCursor: null }),
        get: record("get", SAVED),
        update: record("update", SAVED),
        remove: record("remove", undefined),
        recordReview: record("recordReview", SAVED),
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
      ["post", "/api/v1/vocabulary"],
      ["get", "/api/v1/vocabulary"],
      ["get", "/api/v1/vocabulary/abc"],
      ["patch", "/api/v1/vocabulary/abc"],
      ["delete", "/api/v1/vocabulary/abc"],
      ["post", "/api/v1/vocabulary/abc/reviews"],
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
      // The service must never be reached on an unauthenticated request.
      expect(calls).toHaveLength(0);
    });

    it("scopes every call to the resolved user, never to anything in the request", async () => {
      reset();
      await request(app.getHttpServer())
        .get("/api/v1/vocabulary")
        .query({ limit: "5" })
        // A caller trying to name someone else: there is no parameter for it,
        // and a stray field must not become one.
        .query({ userId: "0192f3a4-0000-7000-8000-000000000002" })
        .expect(400);

      reset();
      await request(app.getHttpServer()).get("/api/v1/vocabulary").expect(200);
      expect(calls[0].userId).toBe(LEARNER.id);
    });
  });

  // --- request conventions (PLAT-02 §4.3, §5) --------------------------------

  describe("requests", () => {
    it("rejects an unknown field with VALIDATION_FAILED and a field map", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: {
            skill: "READING",
            sourceKind: "TEACHER_LEXICON",
            contentRef: { lessonId: "kakapo-demo" },
          },
          surprise: true,
        });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
      // Named, not collapsed into one anonymous entry — the first run of
      // this test found the pipe doing exactly that.
      expect(response.body.error.details.fields).toEqual({ surprise: "UNKNOWN_FIELD" });
      expect(calls).toHaveLength(0);
    });

    it("names the offending nested path in the field map", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({ term: "nocturnal", provenance: { skill: "READING", sourceKind: "TEACHER_LEXICON", contentRef: {} } });

      expect(response.status).toBe(400);
      expect(response.body.error.details.fields["provenance.contentRef.lessonId"]).toBe("REQUIRED");
    });

    it("rejects an empty PATCH body rather than silently doing nothing", async () => {
      reset();
      const response = await request(app.getHttpServer()).patch("/api/v1/vocabulary/abc").send({});

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_FAILED");
    });

    it("accepts a valid save and returns 201 with the saved item", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: {
            skill: "READING",
            sourceKind: "TEACHER_LEXICON",
            contentRef: { lessonId: "kakapo-demo", entryId: "lex-nocturnal" },
          },
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual(SAVED);
      expect(calls[0].method).toBe("save");
    });

    it("accepts a clientItemId and passes it through (VOC-04)", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: {
            skill: "READING",
            sourceKind: "TEACHER_LEXICON",
            contentRef: { lessonId: "kakapo-demo" },
          },
          clientItemId: "reading:kakapo-demo:lex-nocturnal",
        })
        .expect(201);
      expect((calls[0].args[0] as { clientItemId?: string }).clientItemId).toBe(
        "reading:kakapo-demo:lex-nocturnal",
      );
    });

    it("rejects an empty clientItemId rather than treating it as absent", async () => {
      // Same reasoning as BE-04's clientRef: "" and "not provided" must not
      // mean the same thing to the server and different things to the
      // client, or an empty string could silently disable the caller's own
      // deduplication.
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: {
            skill: "READING",
            sourceKind: "TEACHER_LEXICON",
            contentRef: { lessonId: "kakapo-demo" },
          },
          clientItemId: "   ",
        });
      expect(response.status).toBe(400);
      expect(calls).toHaveLength(0);
    });

    it("accepts all three source kinds, including QUICK_TRANSLATE", async () => {
      for (const sourceKind of ["TEACHER_LEXICON", "MANUAL_SELECTION", "QUICK_TRANSLATE"]) {
        reset();
        await request(app.getHttpServer())
          .post("/api/v1/vocabulary")
          .send({
            term: "nocturnal",
            provenance: { skill: "READING", sourceKind, contentRef: { lessonId: "kakapo-demo" } },
          })
          .expect(201);
      }
    });

    it("returns 204 with no body on delete", async () => {
      reset();
      const response = await request(app.getHttpServer()).delete("/api/v1/vocabulary/abc");
      expect(response.status).toBe(204);
      expect(response.body).toEqual({});
    });

    it("accepts savedAt and initialReviewState for a migrated word (VOC-04 / V5-05)", async () => {
      reset();
      const initialReviewState = {
        status: "LEARNING",
        difficulty: 4,
        reviewCount: 3,
        correctCount: 2,
        wrongCount: 1,
        lastReviewedAt: "2026-09-01T00:00:00.000Z",
        nextReviewAt: "2026-09-20T00:00:00.000Z",
        reviewIntervalDays: 6,
      };
      await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: { skill: "READING", sourceKind: "TEACHER_LEXICON", contentRef: { lessonId: "kakapo-demo" } },
          savedAt: "2026-08-15T00:00:00.000Z",
          initialReviewState,
        })
        .expect(201);

      const passed = calls[0].args[0] as { savedAt?: string; initialReviewState?: unknown };
      expect(passed.savedAt).toBe("2026-08-15T00:00:00.000Z");
      expect(passed.initialReviewState).toEqual(initialReviewState);
    });

    it("rejects an out-of-range difficulty inside initialReviewState", async () => {
      reset();
      const response = await request(app.getHttpServer())
        .post("/api/v1/vocabulary")
        .send({
          term: "nocturnal",
          provenance: { skill: "READING", sourceKind: "TEACHER_LEXICON", contentRef: { lessonId: "kakapo-demo" } },
          initialReviewState: {
            status: "LEARNING",
            difficulty: 9,
            reviewCount: 0,
            correctCount: 0,
            wrongCount: 0,
          },
        });
      expect(response.status).toBe(400);
      expect(calls).toHaveLength(0);
    });

    it("accepts isFavorite on update (VOC-04 / V5-05)", async () => {
      reset();
      await request(app.getHttpServer())
        .patch("/api/v1/vocabulary/abc")
        .send({ isFavorite: true })
        .expect(200);
      expect((calls[0].args[1] as { isFavorite?: boolean }).isFavorite).toBe(true);
    });

    it("accepts expectedReviewCount on a review (VOC-04 / V5-05)", async () => {
      reset();
      await request(app.getHttpServer())
        .post("/api/v1/vocabulary/abc/reviews")
        .send({
          mode: "QUICK_RECALL",
          result: "CORRECT",
          reviewedAt: new Date().toISOString(),
          schedule: { status: "LEARNING", difficulty: 3, nextReviewAt: new Date().toISOString(), reviewIntervalDays: 1 },
          expectedReviewCount: 2,
        })
        .expect(201);
      expect((calls[0].args[1] as { expectedReviewCount?: number }).expectedReviewCount).toBe(2);
    });
  });

  // --- response conventions (PLAT-02 §4.1) ------------------------------------

  describe("responses", () => {
    it("returns a bare object for a single resource — no envelope", async () => {
      reset();
      const response = await request(app.getHttpServer()).get("/api/v1/vocabulary/abc").expect(200);
      expect(response.body).toEqual(SAVED);
      expect(response.body).not.toHaveProperty("data");
    });

    it("returns { items, nextCursor } for a collection", async () => {
      reset();
      const response = await request(app.getHttpServer()).get("/api/v1/vocabulary").expect(200);
      expect(response.body).toEqual({ items: [SAVED], nextCursor: null });
    });

    it("rejects offset-style paging: only limit and cursor are accepted", async () => {
      reset();
      await request(app.getHttpServer()).get("/api/v1/vocabulary").query({ page: "2" }).expect(400);
      reset();
      await request(app.getHttpServer()).get("/api/v1/vocabulary").query({ offset: "20" }).expect(400);
      reset();
      await request(app.getHttpServer()).get("/api/v1/vocabulary").query({ limit: "101" }).expect(400);
    });

    it("passes a valid cursor through to the service", async () => {
      reset();
      await request(app.getHttpServer())
        .get("/api/v1/vocabulary")
        .query({ limit: "10", cursor: "abc", status: "LEARNING", dueOnly: "true" })
        .expect(200);

      expect(calls[0].args[0]).toEqual({
        limit: 10,
        cursor: "abc",
        status: "LEARNING",
        dueOnly: true,
      });
    });
  });
});
