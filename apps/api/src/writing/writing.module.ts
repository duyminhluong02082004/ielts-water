import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WritingController } from "./writing.controller";
import { WritingService } from "./writing.service";
import { WritingAssessmentController } from "./assessment/writing-assessment.controller";
import { WritingAssessmentService } from "./assessment/writing-assessment.service";

@Module({
  imports: [AiModule, AuthModule, PrismaModule],
  controllers: [WritingController, WritingAssessmentController],
  providers: [WritingService, WritingAssessmentService],
})
export class WritingModule {}
