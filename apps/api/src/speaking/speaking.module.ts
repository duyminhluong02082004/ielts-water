import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { StorageModule } from "../storage/storage.module";
import { SpeakingController } from "./speaking.controller";
import { SpeakingRecordingsController } from "./speaking-recordings.controller";
import { SpeakingService } from "./speaking.service";
import { SpeakingRecordingsService } from "./speaking-recordings.service";
import { SpeakingAssessmentService } from "./assessment/speaking-assessment.service";
import { SelfReviewAssessmentService } from "./assessment/self-review-assessment.service";
import { PronunciationJobsService } from "./pronunciation/pronunciation-jobs.service";
import { PronunciationService } from "./pronunciation/pronunciation.service";
import { pronunciationAssessmentProvider } from "./pronunciation/pronunciation.providers";

@Module({
  imports: [AuthModule, PrismaModule, StorageModule],
  controllers: [SpeakingController, SpeakingRecordingsController],
  providers: [
    SpeakingService,
    SpeakingRecordingsService,
    SpeakingAssessmentService,
    SelfReviewAssessmentService,
    pronunciationAssessmentProvider,
    PronunciationJobsService,
    PronunciationService,
  ],
  exports: [PronunciationJobsService],
})
export class SpeakingModule {}
