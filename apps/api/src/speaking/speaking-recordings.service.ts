import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { playbackPath } from "./playback/recording-playback";
import { uuidv7 } from "../common/ids/uuidv7";
import { STORAGE_SERVICE, storageNotConfigured, type StorageService } from "../storage/storage.service";
import { SpeakingService } from "./speaking.service";
import { SpeakingAssessmentService } from "./assessment/speaking-assessment.service";
import { PronunciationService } from "./pronunciation/pronunciation.service";
import {
  MAX_RECORDING_BYTES,
  PLAYBACK_URL_TTL_SECONDS,
  RECORDING_MIME_EXTENSIONS,
  SPEAKING_LESSON_PREFIX,
  type SpeakingRecordingResource,
  type SpeakingSessionResource,
  type UploadRecordingFields,
} from "./speaking.schema";

export type UploadedAudio = { buffer: Buffer; mimetype: string; size: number };

type RecordingRow = {
  id: string;
  attemptId: string;
  questionKey: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  durationMs: number;
  startedAt: Date;
  completedAt: Date;
  createdAt: Date;
};

/**
 * A learner's recordings. Every read and write is scoped to the caller's own
 * user id (from the session, never from the request), and anything that is
 * not theirs answers 404 exactly like something that does not exist — the
 * same rule attempts.service.ts follows.
 *
 * The audio bytes go through StorageService only; this service never knows
 * which provider holds them.
 */
@Injectable()
export class SpeakingRecordingsService {
  private readonly logger = new Logger(SpeakingRecordingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly speaking: SpeakingService,
    private readonly assessment: SpeakingAssessmentService,
    private readonly pronunciation: PronunciationService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async upload(
    userId: string,
    fields: UploadRecordingFields,
    file: UploadedAudio | undefined,
  ): Promise<SpeakingRecordingResource> {
    if (!this.storage.isConfigured) throw storageNotConfigured();

    const mimeType = validateAudio(file);
    const audio = file as UploadedAudio;

    const attempt = await this.prisma.attempt.findFirst({
      where: { id: fields.attemptId, userId, skill: "SPEAKING" },
      select: { id: true, status: true, lessonId: true },
    });
    if (!attempt) throw attemptNotFound();
    if (attempt.status !== "IN_PROGRESS") {
      throw new ConflictException({
        code: "ATTEMPT_NOT_IN_PROGRESS",
        message: `The attempt is ${attempt.status} and can no longer take recordings.`,
      });
    }

    const allowedKeys = await this.speaking.questionKeysForLesson(attempt.lessonId);
    // AI-05: an AI examiner session also answers the follow-ups the examiner
    // actually asked in this session — and only those.
    const isAskedFollowUp =
      !allowedKeys.has(fields.questionKey) &&
      attempt.lessonId.startsWith(SPEAKING_LESSON_PREFIX.live) &&
      (await this.prisma.speakingExaminerTurn.count({ where: { attemptId: attempt.id, key: fields.questionKey } })) > 0;
    if (!allowedKeys.has(fields.questionKey) && !isAskedFollowUp) {
      throw new BadRequestException({
        code: "QUESTION_NOT_IN_LESSON",
        message: "The question does not belong to this session's lesson.",
      });
    }

    const startedAt = new Date(fields.startedAt);
    const completedAt = new Date(fields.completedAt);
    if (completedAt.getTime() < startedAt.getTime()) {
      throw new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "completedAt cannot be earlier than startedAt.",
        details: { fields: { completedAt: "INVALID" } },
      });
    }

    const id = uuidv7();
    const storageKey = `audio/speaking/${userId}/${attempt.id}/${id}.${RECORDING_MIME_EXTENSIONS[mimeType]}`;

    // Bytes first, row second: a row must never point at audio that was not
    // stored. If the row then fails, the new object is removed again.
    await this.storage.put(storageKey, audio.buffer, mimeType);

    let replaced: { storageKey: string } | null = null;
    let row: RecordingRow;
    try {
      [replaced, row] = await this.prisma.$transaction(async (tx) => {
        const previous = await tx.speakingRecording.findUnique({
          where: { attemptId_questionKey: { attemptId: attempt.id, questionKey: fields.questionKey } },
          select: { id: true, storageKey: true },
        });
        if (previous) await tx.speakingRecording.delete({ where: { id: previous.id } });

        const created = await tx.speakingRecording.create({
          data: {
            id,
            userId,
            attemptId: attempt.id,
            questionKey: fields.questionKey,
            storageKey,
            mimeType,
            fileSize: audio.size,
            durationMs: fields.durationMs,
            startedAt,
            completedAt,
          },
        });
        return [previous, created] as const;
      });
    } catch (error: unknown) {
      await this.deleteObjectQuietly(storageKey);
      if (isUniqueViolation(error)) {
        // Two uploads for the same question raced; the other one won.
        throw new ConflictException({
          code: "RECORDING_CONFLICT",
          message: "Another recording for this question was saved at the same time. Try again.",
        });
      }
      throw error;
    }

    // Recording again replaces the old answer — its audio goes too. Failing
    // to delete it leaves an unreferenced object, never a broken recording.
    if (replaced) await this.deleteObjectQuietly(replaced.storageKey);

    // Assessed in the background; a failure there never affects the save.
    await this.pronunciation.requestFor(row.id).catch((error: unknown) =>
      this.logger.warn(`Could not queue pronunciation for ${row.id}: ${error instanceof Error ? error.message : error}`),
    );

    return this.toResource(row);
  }

  async list(userId: string, attemptId: string): Promise<SpeakingRecordingResource[]> {
    if (!this.storage.isConfigured) throw storageNotConfigured();
    await this.assertOwnedAttempt(userId, attemptId);

    const rows = await this.prisma.speakingRecording.findMany({
      where: { userId, attemptId },
      orderBy: { createdAt: "asc" },
    });
    return Promise.all(rows.map((row) => this.toResource(row)));
  }

  async get(userId: string, id: string): Promise<SpeakingRecordingResource> {
    if (!this.storage.isConfigured) throw storageNotConfigured();
    return this.toResource(await this.findOwned(userId, id));
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!this.storage.isConfigured) throw storageNotConfigured();
    const row = await this.findOwned(userId, id);

    // Audio first: if that fails the row stays, so the learner can retry and
    // "deleted" never means "still stored somewhere".
    await this.storage.delete(row.storageKey);
    await this.prisma.speakingRecording.delete({ where: { id: row.id } });
  }

  async getSession(userId: string, attemptId: string): Promise<SpeakingSessionResource> {
    if (!this.storage.isConfigured) throw storageNotConfigured();

    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "SPEAKING" },
      include: { speakingRecordings: { orderBy: { createdAt: "asc" } } },
    });
    if (!attempt) throw attemptNotFound();

    const [recordings, selfReview, examinerTurns] = await Promise.all([
      Promise.all(attempt.speakingRecordings.map((row) => this.toResource(row))),
      this.assessment.getSelfReview(userId, attempt.id),
      this.prisma.speakingExaminerTurn.findMany({
        where: { attemptId: attempt.id },
        orderBy: { createdAt: "asc" },
        select: { key: true, parentKey: true, part: true, questionText: true },
      }),
    ]);

    return {
      attempt: {
        id: attempt.id,
        lessonId: attempt.lessonId,
        mode: attempt.mode,
        status: attempt.status,
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        timeSpentSeconds: attempt.timeSpentSeconds,
        draftState: attempt.draftState,
      },
      recordings,
      selfReview,
      examinerTurns,
    };
  }

  private async assertOwnedAttempt(userId: string, attemptId: string): Promise<void> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: attemptId, userId, skill: "SPEAKING" },
      select: { id: true },
    });
    if (!attempt) throw attemptNotFound();
  }

  private async findOwned(userId: string, id: string): Promise<RecordingRow> {
    const row = await this.prisma.speakingRecording.findFirst({ where: { id, userId } });
    if (!row) {
      throw new NotFoundException({
        code: "RECORDING_NOT_FOUND",
        message: "No recording exists for the given id.",
      });
    }
    return row;
  }

  private async toResource(row: RecordingRow): Promise<SpeakingRecordingResource> {
    // Through the API by default (recording-playback.ts): the storage service's own signed URL
    // names a host only the API's machine may reach. RECORDING_PLAYBACK=storage uses it anyway,
    // for a deployment whose storage is public (e.g. R2 behind a CDN).
    const playbackUrl =
      process.env.RECORDING_PLAYBACK === "storage"
        ? await this.storage.getSignedReadUrl(row.storageKey, PLAYBACK_URL_TTL_SECONDS)
        : playbackPath(row.id, PLAYBACK_URL_TTL_SECONDS);
    return {
      id: row.id,
      attemptId: row.attemptId,
      questionKey: row.questionKey,
      mimeType: row.mimeType,
      fileSize: row.fileSize,
      durationMs: row.durationMs,
      startedAt: row.startedAt.toISOString(),
      completedAt: row.completedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      playbackUrl,
      playbackUrlExpiresAt: new Date(Date.now() + PLAYBACK_URL_TTL_SECONDS * 1000).toISOString(),
    };
  }

  private async deleteObjectQuietly(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error: unknown) {
      this.logger.warn(`Could not delete stored object ${key}: ${error instanceof Error ? error.message : error}`);
    }
  }
}

/**
 * Size, declared type and the file's own leading bytes must all agree it is
 * audio of an accepted kind — the declared MIME type alone is whatever the
 * client chose to send. Returns the base MIME type ("audio/webm").
 */
function validateAudio(file: UploadedAudio | undefined): string {
  if (!file || file.size === 0) {
    throw new BadRequestException({
      code: "EMPTY_RECORDING",
      message: "No audio was received.",
      details: { fields: { file: "REQUIRED" } },
    });
  }
  if (file.size > MAX_RECORDING_BYTES) {
    throw new PayloadTooLargeException({
      code: "RECORDING_TOO_LARGE",
      message: `A recording can be at most ${MAX_RECORDING_BYTES / (1024 * 1024)} MB.`,
    });
  }

  const mimeType = file.mimetype.split(";")[0].trim().toLowerCase();
  if (!(mimeType in RECORDING_MIME_EXTENSIONS) || !hasAudioSignature(mimeType, file.buffer)) {
    throw new UnsupportedMediaTypeException({
      code: "UNSUPPORTED_AUDIO_TYPE",
      message: "Recordings must be WebM, Ogg or MP4 audio.",
    });
  }
  return mimeType;
}

function hasAudioSignature(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  switch (mimeType) {
    case "audio/webm":
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    case "audio/ogg":
      return buffer.subarray(0, 4).toString("latin1") === "OggS";
    case "audio/mp4":
      return buffer.subarray(4, 8).toString("latin1") === "ftyp";
    default:
      return false;
  }
}

function attemptNotFound(): NotFoundException {
  return new NotFoundException({
    code: "ATTEMPT_NOT_FOUND",
    message: "No attempt exists for the given id.",
  });
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}
