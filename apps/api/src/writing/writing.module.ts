import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WritingController } from "./writing.controller";
import { WritingService } from "./writing.service";
import { WritingAssessmentController } from "./assessment/writing-assessment.controller";
import { WritingAssessmentService } from "./assessment/writing-assessment.service";
import { SentenceUpgradeController } from "./upgrade/sentence-upgrade.controller";
import { SentenceUpgradeService } from "./upgrade/sentence-upgrade.service";

@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [WritingController, WritingAssessmentController, SentenceUpgradeController],
  providers: [WritingService, WritingAssessmentService, SentenceUpgradeService],
})
export class WritingModule {}
