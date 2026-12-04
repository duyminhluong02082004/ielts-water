import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { parseStartedAt } from "../content-visibility/content-visibility.service";
import { AuthenticatedUserGuard, CurrentUser, OptionalUserGuard, Viewer, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { WritingService } from "./writing.service";
import {
  ListWritingTasksQuerySchema,
  type ListWritingTasksQuery,
  type WritingProgressResource,
  type WritingTaskResource,
  type WritingTaskSummaryResource,
} from "./writing.schema";

/**
 * /api/v1/writing — Writing content (public: authored material, not a
 * learner's own data) plus /progress (reads the caller's own Attempt rows,
 * hence its own guard). Submissions themselves are the existing generic
 * /api/v1/attempts with skill=WRITING and one ESSAY response (WRT-01 §7) —
 * nothing here duplicates that.
 */
@Controller("writing")
export class WritingController {
  constructor(private readonly writing: WritingService) {}

  @Get("tasks")
  listTasks(
    @Query(new ZodBodyPipe(ListWritingTasksQuerySchema)) query: ListWritingTasksQuery,
  ): Promise<Page<WritingTaskSummaryResource>> {
    return this.writing.listTasks(query);
  }

  @Get("tasks/:slug")
  @UseGuards(OptionalUserGuard)
  getTask(@Param("slug") slug: string, @Viewer() viewer: AuthenticatedUser | null, @Query("draftStartedAt") draftStartedAt?: string): Promise<WritingTaskResource> {
    return this.writing.getTaskBySlug(slug, viewer, parseStartedAt(draftStartedAt));
  }

  @Get("progress")
  @UseGuards(AuthenticatedUserGuard)
  getProgress(@CurrentUser() user: AuthenticatedUser): Promise<WritingProgressResource> {
    return this.writing.getProgress(user.id);
  }
}
