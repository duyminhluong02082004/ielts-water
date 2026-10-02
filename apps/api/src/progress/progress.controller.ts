import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { ProgressService } from "./progress.service";
import { InsightsService } from "./insights.service";
import type { MistakeProfile } from "./insights.rules";
import {
  ProgressActivityQuerySchema,
  ProgressHistoryQuerySchema,
  ProgressStreakQuerySchema,
  type ProgressStreakQuery,
  type ProgressStreakResource,
  type ProgressActivityQuery,
  type ProgressActivityResource,
  type ProgressHistoryItemResource,
  type ProgressHistoryQuery,
  type ProgressOverviewResource,
} from "./progress.schema";

/**
 * /api/v1/progress — the caller's own cross-skill progress. Guarded as a
 * whole; there is no userId parameter anywhere, the learner is always the
 * session's user.
 */
@Controller("progress")
@UseGuards(AuthenticatedUserGuard)
export class ProgressController {
  constructor(
    private readonly progress: ProgressService,
    private readonly insights: InsightsService,
  ) {}

  @Get()
  getOverview(@CurrentUser() user: AuthenticatedUser): Promise<ProgressOverviewResource> {
    return this.progress.getOverview(user.id);
  }

  @Get("activity")
  getActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ProgressActivityQuerySchema)) query: ProgressActivityQuery,
  ): Promise<ProgressActivityResource> {
    return this.progress.getActivity(user.id, query);
  }

  // Light on purpose — the homepage asks for this on every visit.
  @Get("streak")
  getStreak(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ProgressStreakQuerySchema)) query: ProgressStreakQuery,
  ): Promise<ProgressStreakResource> {
    return this.progress.getStreak(user.id, query);
  }

  /**
   * PROG-03 — the learner's mistake profile: weak question types, answer
   * confusions, recurring writing errors, mispronounced words, and what to
   * practise next. Computed from their own submitted work, no AI.
   */
  @Get("insights")
  getInsights(@CurrentUser() user: AuthenticatedUser): Promise<MistakeProfile> {
    return this.insights.getMistakeProfile(user.id);
  }

  // Also serves "recent activity": the first page with a small limit.
  @Get("history")
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ProgressHistoryQuerySchema)) query: ProgressHistoryQuery,
  ): Promise<Page<ProgressHistoryItemResource>> {
    return this.progress.getHistory(user.id, query);
  }
}
