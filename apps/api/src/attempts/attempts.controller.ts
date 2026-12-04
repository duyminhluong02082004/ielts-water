import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { AttemptsService } from "./attempts.service";
import {
  ListAttemptsQuerySchema,
  StartAttemptRequestSchema,
  SubmitAttemptRequestSchema,
  UpdateAttemptRequestSchema,
  type AttemptResource,
  type ListAttemptsQuery,
  type StartAttemptRequest,
  type SubmitAttemptRequest,
  type UpdateAttemptRequest,
} from "./attempts.schema";

// An attempt id is a UUID; anything else (a browser-local id like `wsub-…`) cannot exist, so it is a plain 404 —
// not a database error. One pipe for every route that takes :id.
const ATTEMPT_ID_PIPE = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/**
 * /api/v1/attempts — a learner's own attempts, drafts included (BE-02 §2.2:
 * a draft is an attempt with status IN_PROGRESS, not a separate resource, so
 * there is no /drafts route).
 *
 * Same seam as the vocabulary endpoints: every route behind
 * AuthenticatedUserGuard, every service call scoped to the resolved user, and
 * no route anywhere accepts a user id from the caller.
 */
@Controller("attempts")
@UseGuards(AuthenticatedUserGuard)
export class AttemptsController {
  constructor(private readonly attempts: AttemptsService) {}

  @Post()
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(StartAttemptRequestSchema)) body: StartAttemptRequest,
  ): Promise<AttemptResource> {
    return this.attempts.start(user.id, body);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ListAttemptsQuerySchema)) query: ListAttemptsQuery,
  ): Promise<Page<AttemptResource>> {
    return this.attempts.list(user.id, query);
  }

  @Get(":id")
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ATTEMPT_ID_PIPE) id: string,
  ): Promise<AttemptResource> {
    return this.attempts.get(user.id, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ATTEMPT_ID_PIPE) id: string,
    @Body(new ZodBodyPipe(UpdateAttemptRequestSchema)) body: UpdateAttemptRequest,
  ): Promise<AttemptResource> {
    return this.attempts.update(user.id, id, body);
  }

  /**
   * Deliberately 200, not 201. Submitting does not create a resource — it
   * transitions the attempt the caller already has — and it is idempotent, so
   * a retry answering 201 would claim a second creation that never happened.
   */
  @Post(":id/submit")
  @HttpCode(200)
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ATTEMPT_ID_PIPE) id: string,
    @Body(new ZodBodyPipe(SubmitAttemptRequestSchema)) body: SubmitAttemptRequest,
  ): Promise<AttemptResource> {
    return this.attempts.submit(user.id, id, body);
  }
}
