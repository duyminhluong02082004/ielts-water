import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module";
import { ParaphraseMapsService } from "../reading/paraphrase/paraphrase-maps.service";
import { readingLessons } from "../reading/reading-content";

/**
 * RD-24 — makes the paraphrase map of every Reading question ahead of
 * learners, so the Review page shows them without anyone having to ask.
 *
 * Safe to run again at any time: a question whose map already exists (at
 * its current content version) is skipped, so a run after new lessons or a
 * content change only makes what is missing. One question at a time — the
 * AI service already paces these background calls under the provider's
 * rate limit (only live, person-is-waiting calls skip the pacing).
 *
 * Usage:
 *   npm run reading:paraphrase-maps                    every lesson
 *   npm run reading:paraphrase-maps -- kakapo-demo     only these lessons
 *   npm run reading:paraphrase-maps -- --except full-reading-test-demo
 *                                                      every lesson but these (e.g. placeholder demo content,
 *                                                      which has no real wording to map and only fails)
 *   npm run reading:paraphrase-maps -- --limit 10      stop after making 10
 *   npm run reading:paraphrase-maps -- --dry-run       count what is missing, make nothing
 */

type Options = { slugs: string[]; except: string[]; limit: number; dryRun: boolean };

function parseArgs(argv: string[]): Options {
  const options: Options = { slugs: [], except: [], limit: Number.POSITIVE_INFINITY, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--except") {
      const slug = argv[(index += 1)];
      if (!slug || slug.startsWith("--")) throw new Error("--except needs a lesson slug");
      options.except.push(slug);
    }
    else if (arg === "--limit") {
      const value = Number(argv[(index += 1)]);
      if (!Number.isInteger(value) || value < 1) throw new Error("--limit needs a positive whole number");
      options.limit = value;
    } else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`);
    else options.slugs.push(arg);
  }
  return options;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const lessons = readingLessons().filter(
    (lesson) => (options.slugs.length === 0 || options.slugs.includes(lesson.slug)) && !options.except.includes(lesson.slug),
  );
  const unknown = [...options.slugs, ...options.except].filter((slug) => !readingLessons().some((lesson) => lesson.slug === slug));
  if (unknown.length) throw new Error(`no such lesson: ${unknown.join(", ")}`);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
  try {
    const maps = app.get(ParaphraseMapsService);
    const totals = { existing: 0, made: 0, failed: 0, missing: 0 };

    for (const lesson of lessons) {
      const present = new Set((await maps.list(lesson.slug)).items.filter((item) => item.status === "completed").map((item) => item.questionId));
      const missing = lesson.questions.filter((question) => !present.has(question.id));
      totals.existing += lesson.questions.length - missing.length;
      console.log(`${lesson.slug}: ${lesson.questions.length} questions, ${missing.length} without a map`);
      if (options.dryRun) {
        totals.missing += missing.length;
        continue;
      }

      for (const question of missing) {
        if (totals.made + totals.failed >= options.limit) break;
        const started = Date.now();
        const outcome = await maps.pregenerate(lesson.slug, question.id);
        totals[outcome] += 1;
        console.log(`  Q${question.questionNumber} (${question.questionType}) → ${outcome} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      }
      if (totals.made + totals.failed >= options.limit) {
        console.log(`Stopped after ${options.limit} (--limit).`);
        break;
      }
    }

    console.log(
      options.dryRun
        ? `Dry run: ${totals.existing} questions have a map, ${totals.missing} do not.`
        : `Done: ${totals.made} made, ${totals.failed} failed, ${totals.existing} already had one.`,
    );
    if (totals.failed) {
      console.log("Failed questions keep no map; run the script again to retry them.");
      process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
