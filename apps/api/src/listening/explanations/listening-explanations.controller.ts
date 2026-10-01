import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { ZodBodyPipe } from "../../common/validation/zod-body.pipe";
import {
  ListeningExplanationsService,
  type ListeningExplanationResource,
  type ListeningExplanationsResource,
} from "./listening-explanations.service";

const RequestExplanationSchema = z.object({ questionNumber: z.number().int().min(1).max(40) }).strict();
type RequestExplanation = z.infer<typeof RequestExplanationSchema>;

/**
 * /api/v1/listening/attempts/:attemptId/explanations — AI explanations of the
 * caller's own wrong answers. GET only reads what exists (never calls the AI);
 * POST asks for one question's explanation and returns 202 while it is made.
 */
@Controller("listening/attempts/:attemptId/explanations")
@UseGuards(AuthenticatedUserGuard)
export class ListeningExplanationsController {
  constructor(private readonly explanations: ListeningExplanationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
  ): Promise<ListeningExplanationsResource> {
    return this.explanations.list(user.id, attemptId);
  }

  @Post()
  @HttpCode(202)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Body(new ZodBodyPipe(RequestExplanationSchema)) body: RequestExplanation,
  ): Promise<ListeningExplanationResource> {
    return this.explanations.request(user.id, attemptId, body.questionNumber);
  }
}
