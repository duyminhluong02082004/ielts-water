import { BadRequestException, Body, Controller, Post } from "@nestjs/common";
import { QuickTranslateService } from "./quick-translate.service";
import {
  QuickTranslateRequestSchema,
  toValidationFieldErrors,
  type QuickTranslateResponse,
} from "./quick-translate.schema";

@Controller("quick-translate")
export class QuickTranslateController {
  constructor(private readonly quickTranslateService: QuickTranslateService) {}

  @Post()
  async translate(@Body() body: unknown): Promise<QuickTranslateResponse> {
    const result = QuickTranslateRequestSchema.safeParse(body);

    if (!result.success) {
      // PLAT-02 §5's documented VALIDATION_FAILED shape — the shared
      // HttpExceptionFilter forwards this `code`/`details` body verbatim
      // (see that file's small RD-22A extension) instead of deriving a
      // generic BAD_REQUEST code, so a client can branch on the field map
      // without parsing prose.
      throw new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "Request body failed validation.",
        details: { fields: toValidationFieldErrors(result.error) },
      });
    }

    return this.quickTranslateService.translate(result.data);
  }
}
