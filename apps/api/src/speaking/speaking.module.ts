import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { StorageModule } from "../storage/storage.module";
import { SpeakingController } from "./speaking.controller";
import { SpeakingRecordingsController } from "./speaking-recordings.controller";
import { SpeakingService } from "./speaking.service";
import { SpeakingRecordingsService } from "./speaking-recordings.service";
import { SpeakingAssessmentService } from "./assessment/speaking-assessment.service";
import { SelfReviewAssessmentService } from "./assessment/self-review-assessment.service";
import { SpeakingAiAssessmentController } from "./assessment/speaking-ai-assessment.controller";
import { SpeakingAiAssessmentService } from "./assessment/speaking-ai-assessment.service";
import { PronunciationJobsService } from "./pronunciation/pronunciation-jobs.service";
import { PronunciationService } from "./pronunciation/pronunciation.service";
import { pronunciationAssessmentProvider } from "./pronunciation/pronunciation.providers";
import { ExaminerController } from "./examiner/examiner.controller";
import { RecordingPlaybackController } from "./playback/recording-playback.controller";
import { ExaminerService } from "./examiner/examiner.service";
import { ExaminerVoiceService } from "./examiner/examiner-voice.service";

@Module({
  imports: [AiModule, AuthModule, PrismaModule, StorageModule],
  controllers: [SpeakingController, SpeakingRecordingsController, SpeakingAiAssessmentController, ExaminerController, RecordingPlaybackController],
  providers: [
    SpeakingService,
    SpeakingRecordingsService,
    SpeakingAssessmentService,
    SelfReviewAssessmentService,
    SpeakingAiAssessmentService,
    pronunciationAssessmentProvider,
    PronunciationJobsService,
    PronunciationService,
    ExaminerService,
    ExaminerVoiceService,
  ],
  exports: [PronunciationJobsService],
})
export class SpeakingModule {}
