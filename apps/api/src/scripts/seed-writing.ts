import "reflect-metadata";
import { keepVisibility } from "./seed-visibility";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma/prisma.service";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { seedWritingTasks } from "../writing/seed-data";
import type { SeedWritingTask } from "../writing/seed-data/types";

/**
 * Populates the authored Writing tasks (src/writing/seed-data/) into
 * Postgres. Same shape as seed-listening.ts: idempotent by slug (delete +
 * recreate on every run), bootstrapped via NestFactory.createApplicationContext.
 *
 * Usage: npm run db:seed-writing
 */

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });

  try {
    const prisma = app.get(PrismaService);

    for (const task of seedWritingTasks) {
      validateSeedTask(task);
      await seedOneTask(prisma, task);
      console.log(`  ok  ${task.slug} (task ${task.task}, ${task.category})`);
    }

    console.log(`db:seed-writing OK — ${seedWritingTasks.length} task(s) seeded.`);
  } finally {
    await app.close();
  }
}

/**
 * A pre-seed content sanity check — the same spirit as apps/web's
 * validateWritingPrompt.ts (which this cannot import across the workspace
 * boundary), narrowed to what would otherwise seed silently wrong data.
 */
function validateSeedTask(task: SeedWritingTask): void {
  const errors: string[] = [];

  if (task.task !== 1 && task.task !== 2) errors.push(`task must be 1 or 2, got ${task.task}`);
  if (!task.promptText.trim()) errors.push("promptText is empty");
  if (task.requirements.length === 0) errors.push("requirements is empty");
  if (task.outline.length < 3) errors.push(`outline has ${task.outline.length} step(s), need >= 3`);

  if (task.task === 1) {
    if (!task.chart) errors.push("Task 1 task has no chart");
    if (!task.keyFeatures || task.keyFeatures.length === 0) {
      errors.push("Task 1 task has no keyFeatures");
    }
    if (task.chart && task.chart.kind !== task.category) {
      errors.push(`Task 1 category is ${task.category} but chart.kind is ${task.chart.kind}`);
    }
  } else {
    const isAdvDis = task.category === "ADVANTAGE_DISADVANTAGE";
    if (isAdvDis && !task.variant) errors.push("ADVANTAGE_DISADVANTAGE task must declare a variant");
    if (!isAdvDis && task.variant) errors.push(`variant is only meaningful for ADVANTAGE_DISADVANTAGE, not ${task.category}`);
  }

  if (task.origin === "ORIGINAL" && (task.sourceUrl || task.sourceTitle)) {
    errors.push("ORIGINAL must not also cite an external source — pick ADAPTED if it was derived");
  }

  if (errors.length > 0) {
    throw new Error(`Invalid seed task "${task.slug}":\n  - ${errors.join("\n  - ")}`);
  }
}

async function seedOneTask(prisma: PrismaService, task: SeedWritingTask): Promise<void> {
  // ADM-02: re-seeding must not silently un-hide content an admin took down, so keep its status and hiddenAt.
  const existing = await prisma.writingTask.findUnique({ where: { slug: task.slug }, select: { status: true, hiddenAt: true } });
  await prisma.writingTask.deleteMany({ where: { slug: task.slug } });

  await prisma.writingTask.create({
    data: {
      ...keepVisibility(existing),
      slug: task.slug,
      title: task.title,
      task: task.task,
      category: task.category,
      variant: task.variant,
      topic: task.topic,
      difficulty: task.difficulty,
      estimatedBand: task.estimatedBand,
      promptText: task.promptText,
      instruction: task.instruction,
      minimumWords: task.minimumWords,
      recommendedMinutes: task.recommendedMinutes,
      chart: task.chart as unknown as InputJsonValue | undefined,
      requirements: task.requirements,
      outline: task.outline,
      keyIdeas: task.keyIdeas,
      keyFeatures: task.keyFeatures ?? [],
      origin: task.origin,
      author: task.author,
      sourceTitle: task.sourceTitle,
      sourceUrl: task.sourceUrl,
      licence: task.licence,
    },
  });
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message.trim() : String(error);
  console.error(`db:seed-writing FAILED — ${message}`);
  process.exitCode = 1;
});
