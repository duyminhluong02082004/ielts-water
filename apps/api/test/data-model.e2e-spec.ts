import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  AttemptResponseType,
  AttemptStatus,
  LearningMode,
  Skill,
  UserRole,
  VocabularyReviewMode,
  VocabularyReviewResult,
  VocabularySourceKind,
  VocabularyStatus,
} from "../src/generated/prisma/enums";

// BE-02 Core Data Model V1 — the part of the model that can be asserted
// without a database: the generated client exposes every model and enum the
// schema declares, with the values apps/web already uses. Like the health
// suite, this boots the real AppModule against an unreachable DATABASE_URL to
// prove none of it needs a connection. The behavioural proof — constraints,
// cascades, UUIDv7 — is `npm run db:model-check`, which does need one.
describe("Core data model (e2e, no database)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it("exposes the seven V1 models through PrismaService", () => {
    const prisma = app.get(PrismaService);
    for (const model of [
      "user",
      "attempt",
      "attemptResponse",
      "vocabularyItem",
      "savedVocabularyItem",
      "vocabularyProvenance",
      "vocabularyReviewLog",
    ] as const) {
      expect(prisma[model], model).toBeDefined();
      expect(typeof prisma[model].findMany, `${model}.findMany`).toBe("function");
    }
  });

  it("keeps the enum values apps/web/src/types/learning.types.ts already uses", () => {
    // SOC-01 added MODERATOR (community moderation); the first three are unchanged.
    expect(Object.values(UserRole)).toEqual(["LEARNER", "TEACHER", "ADMIN", "MODERATOR"]);
    expect(Object.values(Skill)).toEqual(["READING", "LISTENING", "WRITING", "SPEAKING"]);
    expect(Object.values(LearningMode)).toEqual(["EXAM", "PRACTICE", "REVIEW", "STUDY"]);
    expect(Object.values(AttemptStatus)).toEqual(["IN_PROGRESS", "SUBMITTED", "ABANDONED"]);
    expect(Object.values(AttemptResponseType)).toEqual([
      "SELECT",
      "TEXT",
      "CHECKBOX",
      "ESSAY",
      "AUDIO",
      "SPEAKING_TRANSCRIPT",
    ]);
  });

  it("keeps the vocabulary enums apps/web/src/types/readingStudy.types.ts already uses, upper-cased for the wire", () => {
    expect(Object.values(VocabularyStatus)).toEqual(["NEW", "LEARNING", "KNOWN", "HIDDEN"]);
    // QUICK_TRANSLATE stays its own kind: VOC-08 persists it client-side, so
    // collapsing it into MANUAL_SELECTION on the wire would lose the
    // distinction on the learner's first sync — see prisma/schema.prisma.
    expect(Object.values(VocabularySourceKind)).toEqual([
      "TEACHER_LEXICON",
      "MANUAL_SELECTION",
      "QUICK_TRANSLATE",
      // VOC-11: saved from the explanation of a wrong answer (client "mistake").
      "MISTAKE_EXPLANATION",
    ]);
    expect(Object.values(VocabularyReviewMode)).toEqual([
      "QUICK_RECALL",
      "MULTIPLE_CHOICE",
      "MATCHING",
      "TYPING",
      "CLOZE",
      // VOC-11: the word was used in the learner's own essay or answer.
      "PRODUCTION",
    ]);
    expect(Object.values(VocabularyReviewResult)).toEqual(["CORRECT", "WRONG", "FORGOT", "EASY"]);
  });
});
