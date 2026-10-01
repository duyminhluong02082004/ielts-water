import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { ZodBodyPipe } from "../../common/validation/zod-body.pipe";
import {
  ReadingExplanationsService,
  type ReadingExplanationResource,
  type ReadingExplanationsResource,
} from "./reading-explanations.service";

const ClientRefSchema = z.string().trim().min(1).max(200);
const RequestSchema = z.object({ questionId: z.number().int().min(1).max(10_000) }).strict();
type RequestBody = z.infer<typeof RequestSchema>;

/**
 * /api/v1/reading/attempts/:clientRef/explanations — AI explanations of the
 * caller's own wrong Reading answers. `clientRef` is the attempt id the
 * browser created; the attempt itself is synced through POST /attempts.
 * GET only reads; POST asks for one question (202).
 */
@Controller("reading/attempts/:clientRef/explanations")
@UseGuards(AuthenticatedUserGuard)
export class ReadingExplanationsController {
  constructor(private readonly explanations: ReadingExplanationsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("clientRef", new ZodBodyPipe(ClientRefSchema)) clientRef: string,
  ): Promise<ReadingExplanationsResource> {
    return this.explanations.list(user.id, clientRef);
  }

  @Post()
  @HttpCode(202)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Param("clientRef", new ZodBodyPipe(ClientRefSchema)) clientRef: string,
    @Body(new ZodBodyPipe(RequestSchema)) body: RequestBody,
  ): Promise<ReadingExplanationResource> {
    return this.explanations.request(user.id, clientRef, body.questionId);
  }
}
