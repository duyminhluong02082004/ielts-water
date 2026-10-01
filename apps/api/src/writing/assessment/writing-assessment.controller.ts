import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { WritingAssessmentService, type WritingAssessmentResource } from "./writing-assessment.service";

/**
 * /api/v1/writing/attempts/:attemptId/assessment — the AI assessment of the
 * caller's own submitted essay. GET only reads (never calls the AI); POST
 * asks for it and returns 202 while it is being made.
 */
@Controller("writing/attempts/:attemptId/assessment")
@UseGuards(AuthenticatedUserGuard)
export class WritingAssessmentController {
  constructor(private readonly assessments: WritingAssessmentService) {}

  @Get()
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<WritingAssessmentResource> {
    return this.assessments.get(user.id, attemptId);
  }

  @Post()
  @HttpCode(202)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<WritingAssessmentResource> {
    return this.assessments.request(user.id, attemptId);
  }
}
