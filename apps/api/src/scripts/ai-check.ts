import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { z } from "zod";
import { AppModule } from "../app.module";
import { validateAiEnv } from "../ai/ai.env";
import { AiService } from "../ai/ai.service";
import { AiError } from "../ai/ai.types";
import { GeminiProvider } from "../ai/gemini.provider";

/**
 * One small structured call to the configured AI provider, to confirm the key,
 * the model name and JSON-schema output all work. Sends no learner data.
 * Prints the outcome and token counts — never the key.
 *
 * Usage: npm run ai:check
 */

const CheckSchema = z.object({
  answer: z.enum(["TRUE", "FALSE", "NOT GIVEN"]),
  reason: z.string().min(1),
});

async function main(): Promise<void> {
  // Bootstrapped like the seed scripts so .env is loaded exactly as the API loads it.
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const availability = validateAiEnv(process.env);
    if (!availability.configured) throw new Error("AI_PROVIDER is not set — nothing to check.");

    const ai = new AiService(new GeminiProvider(availability.gemini));
    const started = Date.now();
    const result = await ai.generate({
      name: "ai-check",
      system: "You check IELTS True/False/Not Given statements against a passage. Answer in JSON.",
      prompt:
        'Passage: "The library opens at 9 a.m. on weekdays and is closed on Sundays."\n' +
        'Statement: "The library is open on Sunday mornings."',
      schema: CheckSchema,
      maxOutputTokens: 1_024,
    });
    console.log(`OK  ${ai.providerLabel} answered in ${Date.now() - started}ms`);
    console.log(`    answer=${result.data.answer} (expected FALSE)`);
    console.log(`    model=${result.model} tokens in=${result.inputTokens ?? "?"} out=${result.outputTokens ?? "?"}`);
  } catch (error: unknown) {
    const code = error instanceof AiError ? error.code : "ERROR";
    console.error(`FAILED (${code}): ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main();
