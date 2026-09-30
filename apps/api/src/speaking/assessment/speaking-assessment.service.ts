import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { SelfReviewResource, SaveSelfReviewRequest } from "../speaking.schema";
import { SelfReviewAssessmentService } from "./self-review-assessment.service";

/**
 * The one entry point controllers use for assessing a Speaking session. Today
 * it delegates to the learner's self-review only. An automated assessor
 * (speaking-assessment.types.ts's AutomatedSpeakingAssessor) plugs in here as
 * a second path writing assessor: "AI" rows to the same table — the
 * controller, the UI and the submit flow do not change for it.
 */
@Injectable()
export class SpeakingAssessmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly selfReview: SelfReviewAssessmentService,
  ) {}

  async getSelfReview(userId: string, attemptId: string): Promise<SelfReviewResource | null> {
    return this.selfReview.find(userId, attemptId);
  }

  async saveSelfReview(userId: string, request: SaveSelfReviewRequest): Promise<SelfReviewResource> {
    await this.assertOwnedSpeakingAttempt(userId, request.attemptId);
    return this.selfReview.save(userId, request.attemptId, request.ratings, request.notes ?? null);
  }

  private async assertOwnedSpeakingAttempt(userId: string, attemptId: string): Promise<void> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "SPEAKING" },
      select: { id: true },
    });
    // Someone else's attempt answers exactly like a missing one.
    if (!attempt) {
      throw new NotFoundException({
        code: "ATTEMPT_NOT_FOUND",
        message: "No attempt exists for the given id.",
      });
    }
  }
}
