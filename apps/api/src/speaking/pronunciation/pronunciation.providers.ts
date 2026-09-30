import type { Provider } from "@nestjs/common";
import { AzurePronunciationService } from "./azure-pronunciation.service";
import { validatePronunciationEnv } from "./pronunciation.env";
import { PRONUNCIATION_ASSESSMENT_SERVICE, type PronunciationAssessmentService } from "./pronunciation.types";

/** The configured provider, or null when PRONUNCIATION_PROVIDER is unset. */
export const pronunciationAssessmentProvider: Provider = {
  provide: PRONUNCIATION_ASSESSMENT_SERVICE,
  useFactory: (): PronunciationAssessmentService | null => {
    const availability = validatePronunciationEnv(process.env);
    return availability.configured ? new AzurePronunciationService(availability.azure) : null;
  },
};
