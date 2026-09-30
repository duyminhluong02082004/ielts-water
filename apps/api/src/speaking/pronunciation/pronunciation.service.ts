import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { PronunciationJobsService } from "./pronunciation-jobs.service";

export type PronunciationWordResource = {
  word: string;
  display: string;
  pronunciationScore: number | null;
  status: "correct" | "needs_improvement" | "incorrect";
  errorType: string | null;
  feedback: string;
  startTime: number;
  endTime: number;
  phonemes: { phoneme: string; score: number | null }[];
};

export type PronunciationResource = {
  recordingId: string;
  // "not_available": no provider is configured, so there will be no result.
  status: "not_available" | "pending" | "processing" | "completed" | "failed";
  transcript: string | null;
  overallScore: number | null;
  accuracyScore: number | null;
  fluencyScore: number | null;
  prosodyScore: number | null;
  provider: string | null;
  language: string | null;
  errorCode: string | null;
  words: PronunciationWordResource[];
  updatedAt: string | null;
};

/**
 * The learner-facing side of pronunciation assessment. Every read is scoped
 * to the caller's own recording; anyone else's answers 404, like every other
 * Speaking endpoint.
 */
@Injectable()
export class PronunciationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: PronunciationJobsService,
  ) {}

  /** Queues an assessment for a newly saved recording. A no-op when disabled. */
  async requestFor(recordingId: string): Promise<void> {
    if (!this.jobs.enabled) return;
    const row = await this.prisma.pronunciationAssessment.upsert({
      where: { recordingId },
      create: { recordingId },
      update: {},
      select: { id: true },
    });
    this.jobs.enqueue(row.id);
  }

  async getForRecording(userId: string, recordingId: string): Promise<PronunciationResource> {
    await this.assertOwned(userId, recordingId);

    let row = await this.find(recordingId);
    // A recording saved before assessment was switched on gets assessed the
    // first time someone asks for it.
    if (!row && this.jobs.enabled) {
      await this.requestFor(recordingId);
      row = await this.find(recordingId);
    }
    return toResource(recordingId, row);
  }

  async retry(userId: string, recordingId: string): Promise<PronunciationResource> {
    await this.assertOwned(userId, recordingId);
    const row = await this.find(recordingId);

    if (!row) {
      await this.requestFor(recordingId);
    } else if (row.status === "FAILED" && this.jobs.enabled) {
      await this.prisma.pronunciationAssessment.update({
        where: { id: row.id },
        data: { status: "PENDING", attempts: 0, errorCode: null, errorMessage: null },
      });
      this.jobs.enqueue(row.id);
    }
    return toResource(recordingId, await this.find(recordingId));
  }

  private find(recordingId: string) {
    return this.prisma.pronunciationAssessment.findUnique({
      where: { recordingId },
      include: { words: { orderBy: { order: "asc" } } },
    });
  }

  private async assertOwned(userId: string, recordingId: string): Promise<void> {
    const recording = await this.prisma.speakingRecording.findFirst({
      where: { id: recordingId, userId },
      select: { id: true },
    });
    if (!recording) {
      throw new NotFoundException({ code: "RECORDING_NOT_FOUND", message: "No recording exists for the given id." });
    }
  }
}

type Row = NonNullable<Awaited<ReturnType<PronunciationService["find"]>>>;

function toResource(recordingId: string, row: Row | null): PronunciationResource {
  if (!row) {
    return {
      recordingId,
      status: "not_available",
      transcript: null,
      overallScore: null,
      accuracyScore: null,
      fluencyScore: null,
      prosodyScore: null,
      provider: null,
      language: null,
      errorCode: null,
      words: [],
      updatedAt: null,
    };
  }

  return {
    recordingId,
    status: row.status.toLowerCase() as PronunciationResource["status"],
    transcript: row.transcript,
    overallScore: row.overallScore,
    accuracyScore: row.accuracyScore,
    fluencyScore: row.fluencyScore,
    prosodyScore: row.prosodyScore,
    provider: row.provider,
    language: row.language,
    errorCode: row.status === "FAILED" ? row.errorCode : null,
    words: row.words.map((word) => ({
      word: word.word,
      display: word.display,
      pronunciationScore: word.pronunciationScore,
      status: word.status.toLowerCase() as PronunciationWordResource["status"],
      errorType: word.errorType,
      feedback: word.feedback,
      startTime: word.startTime,
      endTime: word.endTime,
      phonemes: (word.phonemes as PronunciationWordResource["phonemes"] | null) ?? [],
    })),
    updatedAt: row.updatedAt.toISOString(),
  };
}
