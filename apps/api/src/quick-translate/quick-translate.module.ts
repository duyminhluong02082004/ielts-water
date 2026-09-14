import { Module } from "@nestjs/common";
import { QuickTranslateController } from "./quick-translate.controller";
import { QuickTranslateService } from "./quick-translate.service";
import { QUICK_TRANSLATE_CONFIG } from "./quick-translate.constants";
import { validateQuickTranslateEnv } from "./quick-translate.env";

@Module({
  controllers: [QuickTranslateController],
  providers: [
    QuickTranslateService,
    {
      provide: QUICK_TRANSLATE_CONFIG,
      // Runs at module construction (app bootstrap), so a missing/invalid
      // DEEPL_API_KEY fails startup loudly — the same "fail fast, fail
      // clear" guarantee env.schema.ts already gives DATABASE_URL — without
      // that shared, app-wide validation file needing to know this module
      // exists.
      useFactory: () => validateQuickTranslateEnv(process.env),
    },
  ],
})
export class QuickTranslateModule {}
