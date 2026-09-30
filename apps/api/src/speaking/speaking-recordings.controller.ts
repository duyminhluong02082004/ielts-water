import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { SpeakingRecordingsService } from "./speaking-recordings.service";
import { SpeakingAssessmentService } from "./assessment/speaking-assessment.service";
import { PronunciationService, type PronunciationResource } from "./pronunciation/pronunciation.service";
import {
  ListRecordingsQuerySchema,
  MAX_RECORDING_BYTES,
  SaveSelfReviewRequestSchema,
  UploadRecordingFieldsSchema,
  type ListRecordingsQuery,
  type SaveSelfReviewRequest,
  type SelfReviewResource,
  type SpeakingRecordingResource,
  type SpeakingSessionResource,
  type UploadRecordingFields,
} from "./speaking.schema";

/**
 * A learner's own recordings, sessions and self-reviews. Guarded as a whole —
 * every route here reads or writes something that belongs to the caller, and
 * the caller is always the session's user, never an id from the request.
 */
@Controller("speaking")
@UseGuards(AuthenticatedUserGuard)
export class SpeakingRecordingsController {
  constructor(
    private readonly recordings: SpeakingRecordingsService,
    private readonly assessment: SpeakingAssessmentService,
    private readonly pronunciation: PronunciationService,
  ) {}

  @Post("recordings")
  @UseInterceptors(
    FileInterceptor("file", {
      // Held in memory, then handed to StorageService — never written to the
      // API's own disk. The limit stops an oversize body while it streams in.
      limits: { fileSize: MAX_RECORDING_BYTES, files: 1, fields: 10 },
    }),
  )
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(UploadRecordingFieldsSchema)) fields: UploadRecordingFields,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<SpeakingRecordingResource> {
    return this.recordings.upload(user.id, fields, file);
  }

  @Get("recordings")
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ListRecordingsQuerySchema)) query: ListRecordingsQuery,
  ): Promise<SpeakingRecordingResource[]> {
    return this.recordings.list(user.id, query.attemptId);
  }

  @Get("recordings/:id")
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<SpeakingRecordingResource> {
    return this.recordings.get(user.id, id);
  }

  @Delete("recordings/:id")
  @HttpCode(204)
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.recordings.remove(user.id, id);
  }

  @Get("recordings/:id/pronunciation")
  getPronunciation(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<PronunciationResource> {
    return this.pronunciation.getForRecording(user.id, id);
  }

  // Re-queues a FAILED assessment; returns the (now pending) state.
  @Post("recordings/:id/pronunciation/retry")
  @HttpCode(202)
  retryPronunciation(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<PronunciationResource> {
    return this.pronunciation.retry(user.id, id);
  }

  @Get("sessions/:attemptId")
  getSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param("attemptId", ParseUUIDPipe) attemptId: string,
  ): Promise<SpeakingSessionResource> {
    return this.recordings.getSession(user.id, attemptId);
  }

  // Upsert of the one self-review a session has, hence 200 rather than 201.
  @Post("self-review")
  @HttpCode(200)
  saveSelfReview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(SaveSelfReviewRequestSchema)) body: SaveSelfReviewRequest,
  ): Promise<SelfReviewResource> {
    return this.assessment.saveSelfReview(user.id, body);
  }
}
