import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import type { Env } from "./config/env.schema";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Leading slash is required: under Nest 12 + Express 5, a prefix without
  // one lets unmatched "/api/v1/..." routes bypass Nest's not-found handler
  // entirely, skipping the PLAT-02 exception envelope below.
  app.setGlobalPrefix("/api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());

  const configService = app.get(ConfigService<Env, true>);
  await app.listen(configService.get("PORT", { infer: true }));
}

bootstrap();
