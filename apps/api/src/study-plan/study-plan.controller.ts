import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedUserGuard, CurrentUser, type AuthenticatedUser } from "../auth/current-user";
import { ZodBodyPipe } from "../common/validation/zod-body.pipe";
import { CoachService, type CoachResource } from "./coach.service";
import { BandProgressService } from "./band-progress.service";
import { StudyPlanService } from "./study-plan.service";
import { BandProgressQuerySchema, StudyPlanQuerySchema, type BandProgressQuery, type BandProgressResource, type StudyPlanQuery, type StudyPlanResource } from "./study-plan.schema";

/** PLAN-02. Guarded as a whole and never takes a user id: the plan is always the session user's own. */
@Controller("learner")
@UseGuards(AuthenticatedUserGuard)
export class StudyPlanController {
  constructor(
    private readonly plan: StudyPlanService,
    private readonly bandProgress: BandProgressService,
  ) {}

  @Get("plan")
  getPlan(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(StudyPlanQuerySchema)) query: StudyPlanQuery): Promise<StudyPlanResource> {
    return this.plan.getPlan(user.id, user.role, query);
  }

  /** PLAN-03: the entry-test baseline against today, with an honest ETA to the goal. */
  @Get("band-progress")
  getBandProgress(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(BandProgressQuerySchema)) query: BandProgressQuery): Promise<BandProgressResource> {
    return this.bandProgress.getBandProgress(user.id, user.role, query);
  }
}

/** PREM-01: the weekly AI Coach note. Premium and staff; a Free learner only ever gets LOCKED. Never takes a user id. */
@Controller("learner/coach")
@UseGuards(AuthenticatedUserGuard)
export class CoachController {
  constructor(private readonly coach: CoachService) {}

  @Get()
  get(@CurrentUser() user: AuthenticatedUser, @Query(new ZodBodyPipe(StudyPlanQuerySchema)) query: StudyPlanQuery): Promise<CoachResource> {
    return this.coach.get(user.id, user.role, query);
  }

  @Post()
  @HttpCode(200)
  generate(@CurrentUser() user: AuthenticatedUser, @Body(new ZodBodyPipe(StudyPlanQuerySchema)) body: StudyPlanQuery): Promise<CoachResource> {
    return this.coach.generate(user.id, user.role, body);
  }
}
