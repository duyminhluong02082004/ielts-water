import {
  BadGatewayException,
  GatewayTimeoutException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { QUICK_TRANSLATE_AVAILABILITY } from "./quick-translate.constants";
import type { QuickTranslateAvailability } from "./quick-translate.env";
import type { QuickTranslateRequest, QuickTranslateResponse } from "./quick-translate.schema";
import {
  translateWithDeepL,
  TranslationProviderTimeoutError,
  TranslationProviderUnavailableError,
} from "./providers/deepl-translate.provider";

@Injectable()
export class QuickTranslateService {
  private readonly logger = new Logger(QuickTranslateService.name);

  constructor(
    @Inject(QUICK_TRANSLATE_AVAILABILITY)
    private readonly availability: QuickTranslateAvailability,
  ) {}

  async translate(
    request: QuickTranslateRequest,
  ): Promise<QuickTranslateResponse> {
    if (!this.availability.configured) {
      // No provider credential is configured — this is an expected,
      // controlled state (not a bug), so it must never attempt a
      // provider call and must never leak *why* it is unavailable.
      this.logger.warn("Quick Translate: request received but no provider is configured");
      throw new ServiceUnavailableException(
        "Quick Translate is not currently available.",
      );
    }

    try {
      const translatedText = await translateWithDeepL({
        text: request.text,
        context: request.context,
        config: this.availability.config,
      });

      return { translatedText };
    } catch (error) {
      // Provider/network failures are logged server-side with full detail
      // (never sent to the client — see the exceptions thrown below,
      // whose messages are generic and provider-detail-free) and mapped
      // to normal HTTP semantics the shared PLAT-02 exception filter
      // already turns into a controlled envelope.
      if (error instanceof TranslationProviderTimeoutError) {
        this.logger.warn("Quick Translate: DeepL request timed out");
        throw new GatewayTimeoutException(
          "The translation provider took too long to respond.",
        );
      }

      if (error instanceof TranslationProviderUnavailableError) {
        this.logger.error(`Quick Translate: ${error.message}`);
        throw new BadGatewayException(
          "The translation provider is currently unavailable.",
        );
      }

      this.logger.error(
        `Quick Translate: unexpected failure — ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException(
        "The translation provider is currently unavailable.",
      );
    }
  }
}
