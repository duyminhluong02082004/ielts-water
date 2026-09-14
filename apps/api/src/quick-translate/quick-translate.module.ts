import { Module } from "@nestjs/common";
import { QuickTranslateController } from "./quick-translate.controller";
import { QuickTranslateService } from "./quick-translate.service";
import { QUICK_TRANSLATE_AVAILABILITY } from "./quick-translate.constants";
import { validateQuickTranslateEnv } from "./quick-translate.env";

@Module({
  controllers: [QuickTranslateController],
  providers: [
    QuickTranslateService,
    {
      provide: QUICK_TRANSLATE_AVAILABILITY,
      // Runs at module construction (app bootstrap). A missing DEEPL_API_KEY
      // resolves to { configured: false } rather than throwing, so this
      // isolated integration never blocks the rest of the API from
      // starting; a malformed DEEPL_TIMEOUT_MS/DEEPL_API_BASE_URL still
      // fails startup loudly, matching env.schema.ts's DATABASE_URL
      // philosophy for values that are actually present but invalid.
      useFactory: () => validateQuickTranslateEnv(process.env),
    },
  ],
})
export class QuickTranslateModule {}
