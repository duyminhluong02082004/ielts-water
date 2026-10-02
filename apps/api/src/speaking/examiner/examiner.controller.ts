import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../../auth/current-user";
import { ZodBodyPipe } from "../../common/validation/zod-body.pipe";
import {
  ExaminerService,
  FollowUpRequestSchema,
  type ExaminerScriptResource,
  type ExaminerTurnResource,
  type FollowUpRequest,
} from "./examiner.service";

/**
 * AI-05 — the AI examiner. Signed-in learners only, like the rest of
 * Speaking practice: the voice and the follow-ups spend free-tier quota,
 * which is only worth spending on a session someone will keep.
 */
@Controller("speaking/examiner")
@UseGuards(AuthenticatedUserGuard)
export class ExaminerController {
  constructor(private readonly examiner: ExaminerService) {}

  @Get(":slug/script")
  script(@Param("slug") slug: string): Promise<ExaminerScriptResource> {
    return this.examiner.getScript(slug);
  }

  /** The examiner saying one scripted line, as mp3. */
  @Get(":slug/lines/:lineId/speech")
  async lineSpeech(@Param("slug") slug: string, @Param("lineId") lineId: string, @Res() response: Response): Promise<void> {
    sendSpeech(response, await this.examiner.lineSpeech(slug, lineId));
  }

  @Post("attempts/:attemptId/follow-ups")
  @HttpCode(200)
  followUp(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Body(new ZodBodyPipe(FollowUpRequestSchema)) body: FollowUpRequest,
  ): Promise<ExaminerTurnResource> {
    return this.examiner.followUp(user.id, attemptId, body);
  }

  /** The examiner asking one of this session's follow-ups, as mp3. */
  @Get("attempts/:attemptId/turns/:key/speech")
  async turnSpeech(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", new ParseUUIDPipe()) attemptId: string,
    @Param("key") key: string,
    @Res() response: Response,
  ): Promise<void> {
    sendSpeech(response, await this.examiner.turnSpeech(user.id, attemptId, key));
  }
}

function sendSpeech(response: Response, audio: Buffer): void {
  // A line's audio never changes for a given text, so the browser may keep it.
  response.set({ "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400", "Content-Length": String(audio.length) });
  response.end(audio);
}
