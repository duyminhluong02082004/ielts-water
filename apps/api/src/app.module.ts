import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AttemptsModule } from "./attempts/attempts.module";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { QuickTranslateModule } from "./quick-translate/quick-translate.module";
import { VocabularyModule } from "./vocabulary/vocabulary.module";
import { validateEnv } from "./config/env.schema";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    HealthModule,
    AttemptsModule,
    QuickTranslateModule,
    VocabularyModule,
  ],
})
export class AppModule {}
