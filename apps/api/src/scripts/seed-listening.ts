import "reflect-metadata";
import { keepVisibility } from "./seed-visibility";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { seedListeningTests } from "../listening/seed-data";
import type { SeedListeningTest } from "../listening/seed-data/types";

/**
 * Populates the ~10 authored Listening tests (src/listening/seed-data/) into
 * Postgres. Unlike db-check/db-model-check/api-check/access-check, this is a
 * durable, idempotent content seed, not a disposable proof run — there was no
 * existing seed convention in this repo to follow (confirmed: no
 * `prisma.seed` config, no seed npm script), so this establishes one,
 * bootstrapped the same way the proof scripts already are
 * (NestFactory.createApplicationContext).
 *
 * Idempotent by slug: each test is deleted (cascading to its sections,
 * questions, transcript and vocabulary) and recreated fresh on every run, so
 * re-running after editing a seed-data file is always safe. ListeningTest.id
 * changing on re-seed is not a problem — nothing holds a foreign key to it;
 * Attempt.lessonId references the stable `slug`, same as every other authored
 * content reference in this schema (PLAT-02 §3.2).
 *
 * Usage: npm run db:seed-listening
 */

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });

  try {
    const prisma = app.get(PrismaService);

    for (const test of seedListeningTests) {
      await seedOneTest(prisma, test);
      console.log(`  ok  ${test.slug} (${test.sections.length} sections, ${countQuestions(test)} questions, ${test.vocabulary.length} vocabulary entries)`);
    }

    console.log(`db:seed-listening OK — ${seedListeningTests.length} test(s) seeded.`);
  } finally {
    await app.close();
  }
}

function countQuestions(test: SeedListeningTest): number {
  return test.sections.reduce((sum, section) => sum + section.questions.length, 0);
}

async function seedOneTest(prisma: PrismaService, test: SeedListeningTest): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // ADM-02: re-seeding must not silently un-hide content an admin took down, so keep its status and hiddenAt.
    const existing = await tx.listeningTest.findUnique({ where: { slug: test.slug }, select: { status: true, hiddenAt: true } });
    await tx.listeningTest.deleteMany({ where: { slug: test.slug } });

    const created = await tx.listeningTest.create({
      data: {
        ...keepVisibility(existing),
        slug: test.slug,
        title: test.title,
        description: test.description,
        topic: test.topic,
        difficulty: test.difficulty,
        estimatedBand: test.estimatedBand,
        durationMinutes: test.durationMinutes,
        source: test.source,
        sections: {
          create: test.sections.map((section) => ({
            sectionNumber: section.sectionNumber,
            title: section.title,
            description: section.description,
            audioUrl: section.audioUrl,
            script: section.script as unknown as InputJsonValue,
            questions: {
              create: section.questions.map((question) => ({
                questionNumber: question.questionNumber,
                questionType: question.questionType,
                questionText: question.questionText,
                payload: question.payload as unknown as InputJsonValue,
                correctAnswer: question.correctAnswer,
                acceptedAnswers: question.acceptedAnswers ?? [],
                explanation: question.explanation,
                difficulty: question.difficulty,
                skill: question.skill,
                keywords: question.keywords ?? [],
              })),
            },
            transcript: {
              create: section.transcript.map((segment) => ({
                order: segment.order,
                speaker: segment.speaker,
                text: segment.text,
                startTime: segment.startTime,
                endTime: segment.endTime,
              })),
            },
          })),
        },
      },
      include: { sections: true },
    });

    if (test.vocabulary.length === 0) return;

    const sectionIdByNumber = new Map(created.sections.map((section) => [section.sectionNumber, section.id]));

    await tx.listeningVocabularyEntry.createMany({
      data: test.vocabulary.map((entry) => ({
        testId: created.id,
        slug: entry.slug,
        term: entry.term,
        ipa: entry.ipa,
        meaning: entry.meaning,
        example: entry.example,
        audioUrl: entry.audioUrl,
        timestampSeconds: entry.timestampSeconds,
        sectionId: entry.sectionNumber !== undefined ? (sectionIdByNumber.get(entry.sectionNumber) ?? null) : null,
      })),
    });
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`db:seed-listening FAILED — ${message}`);
  process.exitCode = 1;
});
