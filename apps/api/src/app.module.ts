import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AttemptsModule } from "./attempts/attempts.module";
import { AuthModule } from "./auth/auth.module";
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
    // Imported at the root so ACC-01's CsrfOriginGuard is registered as an
    // APP_GUARD for every route, not only for modules that import AuthModule.
    AuthModule,
    HealthModule,
    AttemptsModule,
    QuickTranslateModule,
    VocabularyModule,
  ],
})
export class AppModule {}
