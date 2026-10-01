import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { SpeakingAiAssessmentService, type SpeakingAiAssessmentResource } from "./speaking-ai-assessment.service";

/**
 * /api/v1/speaking/sessions/:attemptId/ai-assessment — the AI assessment of
 * the caller's own Speaking session. GET only reads; POST asks for it (202).
 */
@Controller("speaking/sessions/:attemptId/ai-assessment")
@UseGuards(AuthenticatedUserGuard)
export class SpeakingAiAssessmentController {
  constructor(private readonly assessments: SpeakingAiAssessmentService) {}

  @Get()
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<SpeakingAiAssessmentResource> {
    return this.assessments.get(user.id, attemptId);
  }

  @Post()
  @HttpCode(202)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<SpeakingAiAssessmentResource> {
    return this.assessments.request(user.id, attemptId);
  }
}
