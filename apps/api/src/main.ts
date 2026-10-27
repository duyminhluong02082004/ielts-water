import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { allowedWebOrigins, type Env } from "./config/env.schema";
import { PronunciationJobsService } from "./speaking/pronunciation/pronunciation-jobs.service";
import { ListeningExplanationsService } from "./listening/explanations/listening-explanations.service";
import { WritingAssessmentService } from "./writing/assessment/writing-assessment.service";
import { SpeakingAiAssessmentService } from "./speaking/assessment/speaking-ai-assessment.service";
import { ReadingExplanationsService } from "./reading/explanations/reading-explanations.service";

async function bootstrap(): Promise<void> {
  // PAY-01: payment webhooks verify a signature over the exact bytes sent, so
  // the raw body is kept alongside the parsed one.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Leading slash is required: under Nest 12 + Express 5, a prefix without
  // one lets unmatched "/api/v1/..." routes bypass Nest's not-found handler
  // entirely, skipping the PLAT-02 exception envelope below.
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());

  const configService = app.get(ConfigService<Env, true>);

  // DEP-01. QA-02 §3.3 named this exact setting as the one to flip once a
  // known reverse proxy sits in front: `1` trusts exactly the nearest hop's
  // X-Forwarded-For entry as the client address, which is what Railway's
  // edge is. Left off outside production so a local caller cannot hand
  // itself a fake address by sending its own X-Forwarded-For — the header
  // read QA-02 refused to do directly, now scoped to only the one hop that
  // is allowed to supply it.
  // PLAT-03: TRUST_PROXY_HOPS overrides this when the API sits behind a
  // known chain, e.g. a public demo link (Cloudflare tunnel -> Next proxy).
  const trustHops = configService.get("TRUST_PROXY_HOPS", { infer: true });
  if (trustHops !== undefined) {
    if (trustHops > 0) app.set("trust proxy", trustHops);
  } else if (configService.get("NODE_ENV", { infer: true }) === "production") {
    app.set("trust proxy", 1);
  }

  // RD-22B: apps/web (browser) calling apps/api directly for the first time
  // (Quick Translate) — a genuine cross-origin request in local dev (3000
  // vs 3001). General app-wide seam, not Quick-Translate-specific: any
  // future browser-facing endpoint is already covered. Explicit allowlisted
  // origin from config, never "*".
  // ACC-01 added `credentials`: the session cookie is only sent on a
  // cross-origin request when the server says so here AND the client asks
  // with `credentials: "include"`. Both halves are required, and neither is
  // safe with `origin: "*"` — the browser refuses that combination outright,
  // which is why the allowlist above was never a placeholder.
  app.enableCors({
    origin: allowedWebOrigins({
      WEB_APP_ORIGIN: configService.get("WEB_APP_ORIGIN", { infer: true }),
      EXTRA_WEB_ORIGINS: configService.get("EXTRA_WEB_ORIGINS", { infer: true }) ?? [],
    }),
    credentials: true,
  });

  await app.listen(configService.get("PORT", { infer: true }));

  // SPK-02. Picked up here rather than in a lifecycle hook so the seed
  // scripts, which boot the same AppModule, never start background work.
  // A failure here (e.g. the database is not up yet) must not take the API
  // down: the work stays PENDING in the database and is resumed next boot.
  const resumeLog = new Logger("ResumePending");
  for (const [name, resume] of [
    ["pronunciation", () => app.get(PronunciationJobsService).resumePending()],
    ["listening explanations", () => app.get(ListeningExplanationsService).resumePending()],
    ["writing assessments", () => app.get(WritingAssessmentService).resumePending()],
    ["speaking assessments", () => app.get(SpeakingAiAssessmentService).resumePending()],
    ["reading explanations", () => app.get(ReadingExplanationsService).resumePending()],
  ] as const) {
    resume().catch((error: unknown) =>
      resumeLog.error(`Could not resume ${name} jobs: ${error instanceof Error ? error.message.trim().split(/\r?\n/)[0] : String(error)}`),
    );
  }
}

bootstrap();
