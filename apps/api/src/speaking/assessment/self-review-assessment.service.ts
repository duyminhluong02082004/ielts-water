import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { InputJsonValue } from "../../generated/prisma/internal/prismaNamespace";
import type { SelfReviewRatings, SelfReviewResource } from "../speaking.schema";

/**
 * The learner's own rating of a session, on a four-step scale per dimension.
 * It is stored as ratings only: the criterion/band columns on
 * SpeakingAssessment are never written here, and nothing converts a rating
 * into a band — a self-review is not an IELTS score.
 *
 * Ownership is the caller's job (SpeakingAssessmentService checks the attempt
 * belongs to the user before calling in).
 */
@Injectable()
export class SelfReviewAssessmentService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string, attemptId: string): Promise<SelfReviewResource | null> {
    const row = await this.prisma.speakingAssessment.findFirst({
      where: { userId, attemptId, assessor: "SELF", recordingId: null },
    });
    return row ? toResource(row) : null;
  }

  async save(
    userId: string,
    attemptId: string,
    ratings: SelfReviewRatings,
    notes: string | null,
  ): Promise<SelfReviewResource> {
    const existing = await this.prisma.speakingAssessment.findFirst({
      where: { userId, attemptId, assessor: "SELF", recordingId: null },
      select: { id: true },
    });

    const data = { selfRatings: ratings as unknown as InputJsonValue, notes };
    const row = existing
      ? await this.prisma.speakingAssessment.update({ where: { id: existing.id }, data })
      : await this.prisma.speakingAssessment.create({
          data: { ...data, userId, attemptId, assessor: "SELF" },
        });

    return toResource(row);
  }
}

function toResource(row: {
  id: string;
  selfRatings: unknown;
  notes: string | null;
  updatedAt: Date;
}): SelfReviewResource {
  return {
    id: row.id,
    ratings: row.selfRatings as SelfReviewRatings,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}
