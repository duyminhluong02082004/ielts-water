import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PlacementModule } from "../placement/placement.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ProgressModule } from "../progress/progress.module";
import { BandProgressService } from "./band-progress.service";
import { CoachService } from "./coach.service";
import { CoachController, StudyPlanController } from "./study-plan.controller";
import { StudyPlanService } from "./study-plan.service";

// PLAN-02: the weekly plan. ContentVisibilityModule is global, so it is not imported here.
@Module({
  imports: [AiModule, AuthModule, PrismaModule, PlacementModule, ProgressModule],
  controllers: [StudyPlanController, CoachController],
  providers: [StudyPlanService, BandProgressService, CoachService],
})
export class StudyPlanModule {}
