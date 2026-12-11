import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { LearnerController, PlacementController } from "./placement.controller";
import { PlacementService } from "./placement.service";

// PLAN-01: learner goal + the entry test. PLAN-02/03 import PlacementService.
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [LearnerController, PlacementController],
  providers: [PlacementService],
  exports: [PlacementService],
})
export class PlacementModule {}
