import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PlacementModule } from "../placement/placement.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ProgressModule } from "../progress/progress.module";
import { BandProgressService } from "./band-progress.service";
import { StudyPlanController } from "./study-plan.controller";
import { StudyPlanService } from "./study-plan.service";

// PLAN-02: the weekly plan. ContentVisibilityModule is global, so it is not imported here.
@Module({
  imports: [AuthModule, PrismaModule, PlacementModule, ProgressModule],
  controllers: [StudyPlanController],
  providers: [StudyPlanService, BandProgressService],
})
export class StudyPlanModule {}
