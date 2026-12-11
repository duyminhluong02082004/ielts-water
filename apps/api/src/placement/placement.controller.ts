import { Body, Controller, Get, HttpCode, Post, Put, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import type { Page } from "../common/http/pagination";
import { PlacementService } from "./placement.service";
import {
  ListPlacementResultsQuerySchema,
  PutGoalSchema,
  SubmitPlacementSchema,
  type GoalResource,
  type LearnerSummaryResource,
  type ListPlacementResultsQuery,
  type PlacementResultResource,
  type PlacementTestResource,
  type PutGoal,
  type SubmitPlacement,
} from "./placement.schema";

/**
 * PLAN-01. Both controllers are guarded as a whole and never take a user id:
 * the learner is always the session's user.
 */
@Controller("learner")
@UseGuards(AuthenticatedUserGuard)
export class LearnerController {
  constructor(private readonly placement: PlacementService) {}

  // `{ goal: null }` rather than an empty body: a learner with no goal is a normal state.
  @Get("goal")
  async getGoal(@CurrentUser() user: AuthenticatedUser): Promise<{ goal: GoalResource | null }> {
    return { goal: await this.placement.getGoal(user.id) };
  }

  @Put("goal")
  putGoal(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(PutGoalSchema)) body: PutGoal): Promise<GoalResource> {
    return this.placement.putGoal(user.id, body);
  }

  /** Goal + latest placement + the gap between them, in one call (home banner, /progress, PLAN-02). */
  @Get("summary")
  getSummary(@CurrentUser() user: AuthenticatedUser): Promise<LearnerSummaryResource> {
    return this.placement.getSummary(user.id, user.role);
  }
}

@Controller("placement")
@UseGuards(AuthenticatedUserGuard)
export class PlacementController {
  constructor(private readonly placement: PlacementService) {}

  @Get("test")
  getTest(): Promise<PlacementTestResource> {
    return this.placement.getTest();
  }

  @Post("submit")
  @HttpCode(201)
  submit(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(SubmitPlacementSchema)) body: SubmitPlacement): Promise<PlacementResultResource> {
    return this.placement.submit(user.id, user.role, body);
  }

  @Get("results")
  listResults(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodBodyPipe(ListPlacementResultsQuerySchema)) query: ListPlacementResultsQuery,
  ): Promise<Page<PlacementResultResource>> {
    return this.placement.listResults(user.id, query);
  }
}
