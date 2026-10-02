import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { VocabularyService } from "./vocabulary.service";
import { VocabularyUseService, type MistakeWordResource, type PracticeWordResource, type WordUsageResource } from "./vocabulary-use.service";
import {
  ListSavedVocabularyQuerySchema,
  RecordReviewRequestSchema,
  SaveVocabularyRequestSchema,
  UpdateSavedVocabularyRequestSchema,
  type ListSavedVocabularyQuery,
  type RecordReviewRequest,
  type SaveVocabularyRequest,
  type SavedVocabularyResponse,
  type UpdateSavedVocabularyRequest,
} from "./vocabulary.schema";

/**
 * /api/v1/vocabulary — a learner's own saved words.
 *
 * Every route is behind AuthenticatedUserGuard and every service call is
 * scoped to the resolved user. No route accepts a user id from the client:
 * ownership is not something a caller gets to assert (PLAT-02 §5, ACC-09).
 */
@Controller("vocabulary")
@UseGuards(AuthenticatedUserGuard)
export class VocabularyController {
  constructor(
    private readonly vocabulary: VocabularyService,
    private readonly use: VocabularyUseService,
  ) {}

  @Post()
  @HttpCode(201)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodBodyPipe(SaveVocabularyRequestSchema)) body: SaveVocabularyRequest,
  ): Promise<SavedVocabularyResponse> {
    return this.vocabulary.save(user.id, body);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ListSavedVocabularyQuerySchema)) query: ListSavedVocabularyQuery,
  ): Promise<Page<SavedVocabularyResponse>> {
    return this.vocabulary.list(user.id, query);
  }

  /** VOC-11 — words the AI explanations of the learner's wrong answers pointed at. */
  @Get("from-mistakes")
  fromMistakes(@CurrentUser() user: AuthenticatedUser): Promise<MistakeWordResource[]> {
    return this.use.fromMistakes(user.id);
  }

  /** VOC-11 — up to five words still being learned, to try in the next essay or answer. */
  @Get("targets")
  targets(@CurrentUser() user: AuthenticatedUser): Promise<PracticeWordResource[]> {
    return this.use.targets(user.id);
  }

  /** VOC-11 — which saved words the learner used in this essay or Speaking session. */
  @Get("usage/:attemptId")
  usage(@CurrentUser() user: AuthenticatedUser, @Param("attemptId", new ParseUUIDPipe()) attemptId: string): Promise<WordUsageResource> {
    return this.use.usage(user.id, attemptId);
  }

  // Declared after the fixed paths above, which ":id" would otherwise capture.
  @Get(":id")
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<SavedVocabularyResponse> {
    return this.vocabulary.get(user.id, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodBodyPipe(UpdateSavedVocabularyRequestSchema)) body: UpdateSavedVocabularyRequest,
  ): Promise<SavedVocabularyResponse> {
    return this.vocabulary.update(user.id, id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<void> {
    await this.vocabulary.remove(user.id, id);
  }

  @Post(":id/reviews")
  @HttpCode(201)
  recordReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodBodyPipe(RecordReviewRequestSchema)) body: RecordReviewRequest,
  ): Promise<SavedVocabularyResponse> {
    return this.vocabulary.recordReview(user.id, id, body);
  }
}
