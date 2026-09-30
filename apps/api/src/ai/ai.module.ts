import { Module, type Provider } from "@nestjs/common";
import { validateAiEnv } from "./ai.env";
import { AiService } from "./ai.service";
import { AI_PROVIDER, type AiProvider } from "./ai.types";
import { GeminiProvider } from "./gemini.provider";

/** The configured provider, or null when AI_PROVIDER is unset. */
const aiProvider: Provider = {
  provide: AI_PROVIDER,
  useFactory: (): AiProvider | null => {
    const availability = validateAiEnv(process.env);
    return availability.configured ? new GeminiProvider(availability.gemini) : null;
  },
};

/**
 * Imported by each domain module that uses AI (Listening, Writing, Speaking…).
 * Nothing outside src/ai knows which provider is behind AiService.
 */
@Module({
  providers: [aiProvider, AiService],
  exports: [AiService],
})
export class AiModule {}
