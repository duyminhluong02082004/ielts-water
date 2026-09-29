import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { ListeningService } from "./listening.service";
import {
  ListListeningTestsQuerySchema,
  type ListListeningTestsQuery,
  type ListeningProgressResource,
  type ListeningQuestionWithSectionResource,
  type ListeningSectionTranscriptResource,
  type ListeningTestResource,
  type ListeningTestSummaryResource,
} from "./listening.schema";

/**
 * /api/v1/listening — Listening content (public: authored material, not a
 * learner's own data) plus /progress (the one route that reads the caller's
 * own Attempt rows, hence its own guard). Attempts themselves are the
 * existing generic /api/v1/attempts with skill=LISTENING — nothing here
 * duplicates that.
 */
@Controller("listening")
export class ListeningController {
  constructor(private readonly listening: ListeningService) {}

  @Get("tests")
  listTests(
    @Query(new ZodBodyPipe(ListListeningTestsQuerySchema)) query: ListListeningTestsQuery,
  ): Promise<Page<ListeningTestSummaryResource>> {
    return this.listening.listTests(query);
  }

  @Get("tests/:slug")
  getTest(@Param("slug") slug: string): Promise<ListeningTestResource> {
    return this.listening.getTestBySlug(slug);
  }

  @Get("tests/:slug/questions")
  getQuestions(@Param("slug") slug: string): Promise<ListeningQuestionWithSectionResource[]> {
    return this.listening.getQuestionsBySlug(slug);
  }

  @Get("tests/:slug/transcript")
  getTranscript(@Param("slug") slug: string): Promise<ListeningSectionTranscriptResource[]> {
    return this.listening.getTranscriptBySlug(slug);
  }

  @Get("progress")
  @UseGuards(AuthenticatedUserGuard)
  getProgress(@CurrentUser() user: AuthenticatedUser): Promise<ListeningProgressResource> {
    return this.listening.getProgress(user.id);
  }
}
