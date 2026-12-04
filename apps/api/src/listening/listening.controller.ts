import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { parseStartedAt } from "../content-visibility/content-visibility.service";
import { AuthenticatedUserGuard, CurrentUser, OptionalUserGuard, Viewer, type AuthenticatedUser } from "../auth/current-user";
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
  @UseGuards(OptionalUserGuard)
  getTest(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null, @Query("draftStartedAt") draftStartedAt?: string): Promise<ListeningTestResource> {
    return this.listening.getTestBySlug(slug, viewer, parseStartedAt(draftStartedAt));
  }

  @Get("tests/:slug/questions")
  @UseGuards(OptionalUserGuard)
  getQuestions(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null, @Query("draftStartedAt") draftStartedAt?: string): Promise<ListeningQuestionWithSectionResource[]> {
    return this.listening.getQuestionsBySlug(slug, viewer, parseStartedAt(draftStartedAt));
  }

  @Get("tests/:slug/transcript")
  @UseGuards(OptionalUserGuard)
  getTranscript(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null, @Query("draftStartedAt") draftStartedAt?: string): Promise<ListeningSectionTranscriptResource[]> {
    return this.listening.getTranscriptBySlug(slug, viewer, parseStartedAt(draftStartedAt));
  }

  @Get("progress")
  @UseGuards(AuthenticatedUserGuard)
  getProgress(@CurrentUser() user: AuthenticatedUser): Promise<ListeningProgressResource> {
    return this.listening.getProgress(user.id);
  }
}
