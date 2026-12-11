import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ProgressController } from "./progress.controller";
import { ProgressService } from "./progress.service";
import { InsightsService } from "./insights.service";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ProgressController],
  providers: [ProgressService, InsightsService],
  // SOC-02 reads the same facts for verified achievements and journal entries; PLAN-02 reads the mistake profile.
  exports: [ProgressService, InsightsService],
})
export class ProgressModule {}
