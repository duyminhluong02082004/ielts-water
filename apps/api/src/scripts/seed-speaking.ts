import "reflect-metadata";
import { keepVisibility } from "./seed-visibility";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { seedSpeakingMockTests, seedSpeakingTopics } from "../speaking/seed-data";
import type { SeedSpeakingMockTest, SeedSpeakingTopic } from "../speaking/seed-data/types";

/**
 * Populates the authored Speaking question bank (src/speaking/seed-data/)
 * into Postgres. Same shape as seed-writing.ts: idempotent by slug (delete +
 * recreate every run), bootstrapped via NestFactory.createApplicationContext.
 *
 * The whole bank is validated before anything is written, so one bad topic
 * never leaves the database half-seeded.
 *
 * Usage: npm run db:seed-speaking
 */

const QUESTION_TYPE = { 1: "SHORT_ANSWER", 2: "CUE_CARD", 3: "DISCUSSION" } as const;
const DEFAULT_SECONDS = { 1: 30, 2: 120, 3: 60 } as const;
const PART2_PREPARATION_SECONDS = 60;
const DIFFICULTIES = new Set(["EASY", "MEDIUM", "HARD"]);
const DISCUSSION_FOCUSES = new Set([
  "EXPLANATION",
  "OPINION",
  "COMPARISON",
  "CAUSE_EFFECT",
  "PREDICTION",
  "EXAMPLES",
]);
const BAND_RANGE = /^\d\.\d-\d\.\d$/;
const IPA = /^\/[^/]+\/$/;
const MIN_SAMPLE_SENTENCES = { 1: 2, 2: 8, 3: 3 } as const;
const MIN_VOCABULARY = { 1: 3, 2: 6, 3: 3 } as const;

async function main(): Promise<void> {
  const problems = validateBank(seedSpeakingTopics, seedSpeakingMockTests);
  if (problems.length > 0) {
    throw new Error(`the question bank has ${problems.length} problem(s):\n  - ${problems.join("\n  - ")}`);
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const prisma = app.get(PrismaService);

    for (const topic of seedSpeakingTopics) {
      await seedTopic(prisma, topic);
      console.log(`  ok  ${topic.slug} (part ${topic.part}, ${topic.questions.length} question(s))`);
    }
    for (const test of seedSpeakingMockTests) {
      await seedMockTest(prisma, test);
      console.log(`  ok  ${test.slug} (mock test)`);
    }

    const questionCount = seedSpeakingTopics.reduce((sum, topic) => sum + topic.questions.length, 0);
    console.log(
      `db:seed-speaking OK — ${seedSpeakingTopics.length} topic(s), ${questionCount} question(s), ` +
        `${seedSpeakingMockTests.length} mock test(s) seeded.`,
    );
  } finally {
    await app.close();
  }
}

function validateBank(topics: SeedSpeakingTopic[], mockTests: SeedSpeakingMockTest[]): string[] {
  const problems: string[] = [];
  const bySlug = new Map<string, SeedSpeakingTopic>();
  const seenQuestions = new Map<string, string>();

  for (const topic of topics) {
    if (bySlug.has(topic.slug)) problems.push(`${topic.slug}: duplicate slug`);
    bySlug.set(topic.slug, topic);
  }

  for (const topic of topics) {
    const at = (message: string) => problems.push(`${topic.slug}: ${message}`);

    if (!topic.slug.startsWith(`spk-p${topic.part}-`)) at(`slug must start with spk-p${topic.part}-`);
    if (!topic.title.trim()) at("title is empty");
    if (!topic.description.trim()) at("description is empty");
    if (!topic.category.trim()) at("category is empty");
    if (!DIFFICULTIES.has(topic.difficulty)) at(`difficulty ${topic.difficulty} is not EASY/MEDIUM/HARD`);
    if (!BAND_RANGE.test(topic.estimatedBand)) at(`estimatedBand "${topic.estimatedBand}" is not like "5.0-6.5"`);
    if (topic.usefulExpressions.length < 3) at("needs at least 3 usefulExpressions");

    if (topic.part === 2) {
      if (topic.questions.length !== 1) at(`Part 2 needs exactly 1 cue card, has ${topic.questions.length}`);
    } else if (topic.questions.length < 4 || topic.questions.length > 6) {
      at(`Part ${topic.part} needs 4-6 questions, has ${topic.questions.length}`);
    }

    // Part 2 and Part 3 come in pairs that point at each other.
    if (topic.part === 1 && topic.relatedTopicSlug) at("Part 1 topics have no related topic");
    if (topic.part !== 1) {
      const pairedPart = topic.part === 2 ? 3 : 2;
      const related = topic.relatedTopicSlug ? bySlug.get(topic.relatedTopicSlug) : undefined;
      if (!related) at(`relatedTopicSlug must name an existing Part ${pairedPart} topic`);
      else if (related.part !== pairedPart) at(`related topic ${related.slug} is not Part ${pairedPart}`);
      else if (related.relatedTopicSlug !== topic.slug) at(`${related.slug} does not point back to this topic`);
    }

    if (topic.origin === "ORIGINAL" && (topic.sourceUrl || topic.sourceTitle)) {
      at("ORIGINAL must not also cite an external source — pick ADAPTED if it was derived");
    }
    if (topic.origin !== "ORIGINAL" && !topic.sourceTitle) at(`${topic.origin} content needs a sourceTitle`);
    if ((topic.origin === "ADAPTED" || topic.origin === "LICENSED") && !topic.licence) {
      at(`${topic.origin} content needs a licence`);
    }

    topic.questions.forEach((question, index) => {
      const q = (message: string) => at(`question ${index + 1}: ${message}`);
      const text = question.questionText.trim();

      if (!text) q("questionText is empty");
      const normalized = text.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ");
      const firstSeen = seenQuestions.get(normalized);
      if (firstSeen) q(`duplicates a question in ${firstSeen}`);
      else seenQuestions.set(normalized, topic.slug);

      if (topic.part === 2) {
        if (!text.startsWith("Describe")) q('a cue card starts with "Describe"');
        const points = question.cueCardPoints ?? [];
        if (points.length < 3 || points.length > 4) q(`cue card needs 3-4 points, has ${points.length}`);
        if (!question.cueCardClosing?.startsWith("And explain")) q('cueCardClosing must start with "And explain"');
      } else {
        if (!text.endsWith("?")) q("must end with a question mark");
        if (question.cueCardPoints?.length || question.cueCardClosing) q("only Part 2 has cue card points");
      }

      if (topic.part === 3) {
        if (!question.discussionFocus || !DISCUSSION_FOCUSES.has(question.discussionFocus)) {
          q("Part 3 questions need a discussionFocus");
        }
      } else if (question.discussionFocus) {
        q("only Part 3 questions have a discussionFocus");
      }

      if (question.difficulty && !DIFFICULTIES.has(question.difficulty)) q(`difficulty ${question.difficulty} is invalid`);
      if (question.estimatedBand && !BAND_RANGE.test(question.estimatedBand)) q("estimatedBand is not a band range");

      const sentences = question.sampleAnswer.filter((sentence) => sentence.trim());
      if (sentences.length < MIN_SAMPLE_SENTENCES[topic.part]) {
        q(`sample answer needs at least ${MIN_SAMPLE_SENTENCES[topic.part]} sentences, has ${sentences.length}`);
      }

      if (question.vocabulary.length < MIN_VOCABULARY[topic.part]) {
        q(`needs at least ${MIN_VOCABULARY[topic.part]} vocabulary entries, has ${question.vocabulary.length}`);
      }
      const words = new Set<string>();
      for (const entry of question.vocabulary) {
        const word = entry.word.trim().toLowerCase();
        if (words.has(word)) q(`vocabulary "${entry.word}" appears twice`);
        words.add(word);
        if (!IPA.test(entry.ipa)) q(`vocabulary "${entry.word}" IPA "${entry.ipa}" must be written /…/`);
        if (!entry.meaning.trim() || !entry.example.trim() || !entry.partOfSpeech.trim()) {
          q(`vocabulary "${entry.word}" is missing meaning, example or partOfSpeech`);
        }
        if (!DIFFICULTIES.has(entry.difficulty)) q(`vocabulary "${entry.word}" difficulty is invalid`);
      }
    });
  }

  const mockSlugs = new Set<string>();
  for (const test of mockTests) {
    const at = (message: string) => problems.push(`${test.slug}: ${message}`);
    if (mockSlugs.has(test.slug)) at("duplicate slug");
    mockSlugs.add(test.slug);
    if (!test.slug.startsWith("spk-mock-")) at("slug must start with spk-mock-");
    if (!DIFFICULTIES.has(test.difficulty)) at("difficulty is invalid");
    if (!BAND_RANGE.test(test.estimatedBand)) at("estimatedBand is not a band range");
    if (test.part1TopicSlugs.length !== 2) at("a mock test has exactly 2 Part 1 topics");
    for (const slug of test.part1TopicSlugs) {
      if (bySlug.get(slug)?.part !== 1) at(`${slug} is not an existing Part 1 topic`);
    }
    if (bySlug.get(test.part2TopicSlug)?.part !== 2) at(`${test.part2TopicSlug} is not an existing Part 2 topic`);
    if (bySlug.get(test.part3TopicSlug)?.part !== 3) at(`${test.part3TopicSlug} is not an existing Part 3 topic`);
    if (bySlug.get(test.part2TopicSlug)?.relatedTopicSlug !== test.part3TopicSlug) {
      at("Part 3 must be the discussion that follows its Part 2 cue card");
    }
  }

  return problems;
}

async function seedTopic(prisma: PrismaService, topic: SeedSpeakingTopic): Promise<void> {
  // ADM-02: re-seeding must not silently un-hide content an admin took down, so keep its status and hiddenAt.
  const existing = await prisma.speakingTopic.findUnique({ where: { slug: topic.slug }, select: { status: true, hiddenAt: true } });
  await prisma.$transaction([
    prisma.speakingTopic.deleteMany({ where: { slug: topic.slug } }),
    prisma.speakingTopic.create({
      data: {
        ...keepVisibility(existing),
        slug: topic.slug,
        part: topic.part,
        title: topic.title,
        category: topic.category,
        difficulty: topic.difficulty,
        estimatedBand: topic.estimatedBand,
        description: topic.description,
        relatedTopicSlug: topic.relatedTopicSlug ?? null,
        usefulExpressions: topic.usefulExpressions,
        origin: topic.origin,
        author: topic.author,
        sourceTitle: topic.sourceTitle,
        sourceUrl: topic.sourceUrl,
        licence: topic.licence,
        questions: {
          create: topic.questions.map((question, index) => ({
            key: `${topic.slug}#${index + 1}`,
            order: index + 1,
            part: topic.part,
            questionType: QUESTION_TYPE[topic.part],
            questionText: question.questionText.trim(),
            cueCardPoints: question.cueCardPoints ?? [],
            cueCardClosing: question.cueCardClosing ?? null,
            followUpQuestions: question.followUpQuestions ?? [],
            discussionFocus: question.discussionFocus ?? null,
            difficulty: question.difficulty ?? topic.difficulty,
            estimatedBand: question.estimatedBand ?? topic.estimatedBand,
            recommendedSeconds: question.recommendedSeconds ?? DEFAULT_SECONDS[topic.part],
            preparationSeconds: topic.part === 2 ? PART2_PREPARATION_SECONDS : null,
            sampleAnswer: question.sampleAnswer
              .filter((sentence) => sentence.trim())
              .map((sentence) => ({ text: sentence.trim() })) as unknown as InputJsonValue,
            vocabulary: { create: question.vocabulary },
          })),
        },
      },
    }),
  ]);
}

async function seedMockTest(prisma: PrismaService, test: SeedSpeakingMockTest): Promise<void> {
  const existing = await prisma.speakingMockTest.findUnique({ where: { slug: test.slug }, select: { status: true, hiddenAt: true } });
  await prisma.$transaction([
    prisma.speakingMockTest.deleteMany({ where: { slug: test.slug } }),
    prisma.speakingMockTest.create({ data: { ...test, ...keepVisibility(existing) } }),
  ]);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`db:seed-speaking FAILED — ${message}`);
  process.exitCode = 1;
});
