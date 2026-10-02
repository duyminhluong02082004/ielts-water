import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";
import { PrismaService } from "../prisma/prisma.service";
import {
  decodeCursor,
  resolveLimit,
  toPage,
  type Page,
} from "../common/http/pagination";
import type {
  ListSavedVocabularyQuery,
  RecordReviewRequest,
  SaveVocabularyRequest,
  SavedVocabularyResponse,
  UpdateSavedVocabularyRequest,
} from "./vocabulary.schema";

/**
 * Every method takes `userId` from the guard-resolved caller and scopes its
 * query by it. Ownership is enforced by the query, not by a check after the
 * fact: a learner asking for another learner's saved word gets the same 404 as
 * one asking for a word that does not exist, so the endpoint never confirms
 * that someone else's row exists.
 */
@Injectable()
export class VocabularyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * VOC-03: identity is shared and not owned by the first lesson to introduce
   * a word. So saving is upsert-by-normalised-term on VocabularyItem, then
   * upsert on the learner's SavedVocabularyItem, then append the provenance.
   *
   * Saving a word the learner already has is NOT an error and NOT a duplicate:
   * it adds a provenance record (invariant 3 — "first seen in a Reading
   * lesson, later encountered in Writing") and leaves their status, note and
   * schedule untouched. A second encounter is new evidence, not a reset.
   *
   * VOC-04 §2: the learner's own row is now identified by `clientItemId`, not
   * by which VocabularyItem it points to — otherwise two client items that
   * normalise alike would collapse into one, which is exactly the bug that
   * record exists to prevent. A caller with no clientItemId (every BE-03 call
   * before VOC-04) is backfilled with the VocabularyItem's own id, which is
   * the identity this row already had, so that path's behaviour is unchanged.
   */
  async save(userId: string, request: SaveVocabularyRequest): Promise<SavedVocabularyResponse> {
    const normalizedTerm = normalizeTerm(request.term);
    const initial = request.initialReviewState;

    const saved = await this.prisma.$transaction(async (tx) => {
      const item = await tx.vocabularyItem.upsert({
        where: { normalizedTerm },
        update: {},
        create: { term: request.term, normalizedTerm },
      });

      const clientItemId = request.clientItemId ?? item.id;

      const savedItem = await tx.savedVocabularyItem.upsert({
        where: { userId_clientItemId: { userId, clientItemId } },
        // An existing save keeps its status and schedule. `note` is only
        // written when this request carries one, so a later encounter with no
        // note never blanks a note the learner wrote. `vocabularyItemId` is
        // re-asserted on update too — the ordinary case leaves it unchanged
        // (it already points here), and the one case where it would not is a
        // caller reusing the same clientItemId after the word's normalised
        // form changed, which should repoint the row rather than leave it
        // silently stale. `savedAt` and `initialReviewState` are deliberately
        // NOT applied here — see the create branch below for why.
        update: {
          vocabularyItemId: item.id,
          ...(request.note === undefined ? {} : { userNote: request.note }),
        },
        // VOC-04 (V5-05) — the migration case: a browser-only word being
        // saved to the account for the first time carries its own history
        // with it, so it does not land looking freshly saved today with a
        // reset schedule. Both are create-only: once the row exists, a later
        // re-encounter must never move `savedAt` or overwrite a schedule
        // that has since progressed on the server.
        create: {
          userId,
          vocabularyItemId: item.id,
          clientItemId,
          userNote: request.note,
          ...(request.savedAt ? { savedAt: new Date(request.savedAt) } : {}),
          ...(initial
            ? {
                status: initial.status,
                difficulty: initial.difficulty,
                reviewCount: initial.reviewCount,
                correctCount: initial.correctCount,
                wrongCount: initial.wrongCount,
                lastReviewedAt: initial.lastReviewedAt ? new Date(initial.lastReviewedAt) : undefined,
                nextReviewAt: initial.nextReviewAt ? new Date(initial.nextReviewAt) : undefined,
                reviewIntervalDays: initial.reviewIntervalDays ?? undefined,
              }
            : {}),
        },
      });

      await tx.vocabularyProvenance.create({
        data: {
          savedItemId: savedItem.id,
          skill: request.provenance.skill,
          sourceKind: request.provenance.sourceKind,
          lessonId: request.provenance.contentRef.lessonId,
          entryId: request.provenance.contentRef.entryId,
          // The payload is validated as a JSON object and bounded by size
          // (vocabulary.schema.ts); Prisma's InputJsonValue is structurally
          // stricter than Record<string, unknown> only because it also
          // permits arrays and primitives. The cast asserts the narrower
          // thing we already checked, not something unchecked.
          payload: request.provenance.payload as InputJsonValue | undefined,
          encounteredAt: request.provenance.encounteredAt
            ? new Date(request.provenance.encounteredAt)
            : undefined,
        },
      });

      return savedItem.id;
    });

    return this.getOwned(userId, saved);
  }

  async list(
    userId: string,
    query: ListSavedVocabularyQuery,
  ): Promise<Page<SavedVocabularyResponse>> {
    const limit = resolveLimit(query.limit);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.savedVocabularyItem.findMany({
      where: {
        userId,
        ...(query.status ? { status: query.status } : {}),
        // Due means: scheduled and that time has passed, or never scheduled at
        // all — a freshly saved word with no nextReviewAt is due now, which is
        // what VOC-02's queue already assumes.
        ...(query.dueOnly
          ? { OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: new Date() } }] }
          : {}),
        // Keyset pagination on (savedAt desc, id desc): the id tiebreak is
        // what keeps a page boundary stable when several rows share a
        // timestamp, which bulk-saving a lesson's lexicon produces routinely.
        ...(cursor
          ? {
              OR: [
                { savedAt: { lt: new Date(cursor.sortValue) } },
                { savedAt: new Date(cursor.sortValue), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ savedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: { provenance: { orderBy: { encounteredAt: "asc" } }, vocabularyItem: true },
    });

    return toPage(rows.map(toResponse), limit, (row) => ({
      id: row.id,
      sortValue: row.savedAt,
    }));
  }

  async get(userId: string, id: string): Promise<SavedVocabularyResponse> {
    return this.getOwned(userId, id);
  }

  async update(
    userId: string,
    id: string,
    request: UpdateSavedVocabularyRequest,
  ): Promise<SavedVocabularyResponse> {
    await this.assertOwned(userId, id);

    await this.prisma.savedVocabularyItem.update({
      where: { id },
      data: {
        ...(request.status === undefined ? {} : { status: request.status }),
        ...(request.difficulty === undefined ? {} : { difficulty: request.difficulty }),
        // `null` clears the note; omitting the field leaves it alone. The
        // schema allows both, so the distinction has to survive to here.
        ...(request.note === undefined ? {} : { userNote: request.note }),
        ...(request.isFavorite === undefined ? {} : { isFavorite: request.isFavorite }),
      },
    });

    return this.getOwned(userId, id);
  }

  /**
   * Deletes the learner's saved word. The shared VocabularyItem is left alone
   * — BE-02 restricts deleting one that another learner still has, and
   * identity is not one learner's to remove.
   */
  async remove(userId: string, id: string): Promise<void> {
    await this.assertOwned(userId, id);
    await this.prisma.savedVocabularyItem.delete({ where: { id } });
  }

  /**
   * Records one review and applies the schedule the client computed. Two
   * writes, one transaction: the append-only log, and the schedule fields on
   * the learner item (VOC-03 invariant 6 — review history belongs to the saved
   * item, not to a provenance record).
   *
   * VOC-04 (V5-05) — optimistic concurrency on `reviewCount`, the same shape
   * BE-04's `expectedDraftVersion` plays for attempts. Two devices can review
   * the same word between syncs; a stale write is refused rather than
   * silently overwriting whichever device's review lands last, and the
   * refusal carries the current state so the client has something to
   * reconcile against.
   */
  async recordReview(
    userId: string,
    id: string,
    request: RecordReviewRequest,
  ): Promise<SavedVocabularyResponse> {
    const current = await this.findOwnedReviewCount(userId, id);

    if (
      request.expectedReviewCount !== undefined &&
      request.expectedReviewCount !== current.reviewCount
    ) {
      throw new ConflictException({
        code: "REVIEW_COUNT_CONFLICT",
        message: "This word's review state has changed since it was last read.",
        details: { current: await this.getOwned(userId, id) },
      });
    }

    // VOC-11: using a word in an essay or a spoken answer counts once per attempt.
    if (request.mode === "PRODUCTION" && request.contextRef) {
      const counted = await this.prisma.vocabularyReviewLog.count({
        where: { savedItemId: id, mode: "PRODUCTION", contextRef: request.contextRef },
      });
      if (counted > 0) {
        throw new ConflictException({ code: "ALREADY_COUNTED", message: "This use of the word has already been counted." });
      }
    }

    await this.prisma.$transaction([
      this.prisma.vocabularyReviewLog.create({
        data: {
          savedItemId: id,
          mode: request.mode,
          result: request.result,
          reviewedAt: new Date(request.reviewedAt),
          responseTimeMs: request.responseTimeMs,
          contextRef: request.contextRef ?? null,
        },
      }),
      this.prisma.savedVocabularyItem.update({
        where: { id },
        data: {
          status: request.schedule.status,
          difficulty: request.schedule.difficulty,
          nextReviewAt: new Date(request.schedule.nextReviewAt),
          reviewIntervalDays: request.schedule.reviewIntervalDays,
          lastReviewedAt: new Date(request.reviewedAt),
          reviewCount: { increment: 1 },
          correctCount: { increment: request.result === "FORGOT" ? 0 : 1 },
          wrongCount: { increment: request.result === "FORGOT" ? 1 : 0 },
        },
      }),
    ]);

    return this.getOwned(userId, id);
  }

  // --- helpers ---------------------------------------------------------------

  private async assertOwned(userId: string, id: string): Promise<void> {
    const found = await this.prisma.savedVocabularyItem.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!found) throw notFound();
  }

  private async getOwned(userId: string, id: string): Promise<SavedVocabularyResponse> {
    const row = await this.prisma.savedVocabularyItem.findFirst({
      where: { id, userId },
      include: { provenance: { orderBy: { encounteredAt: "asc" } }, vocabularyItem: true },
    });
    if (!row) throw notFound();
    return toResponse(row);
  }

  private async findOwnedReviewCount(userId: string, id: string): Promise<{ reviewCount: number }> {
    const found = await this.prisma.savedVocabularyItem.findFirst({
      where: { id, userId },
      select: { reviewCount: true },
    });
    if (!found) throw notFound();
    return found;
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: "VOCABULARY_ITEM_NOT_FOUND",
    message: "No saved vocabulary item exists for the given id.",
  });
}

/**
 * V1 identity, per BE-02 §2.5: the normalised surface form, decided by the
 * writer rather than the database. Lowercase, trimmed, inner whitespace
 * collapsed — so "  Critically   Endangered " and "critically endangered" are
 * one item. Sense-level identity stays deferred by VOC-03.
 */
export function normalizeTerm(term: string): string {
  return term.trim().toLowerCase().replace(/\s+/g, " ");
}

type SavedRow = {
  id: string;
  clientItemId: string;
  status: SavedVocabularyResponse["status"];
  difficulty: number;
  userNote: string | null;
  isFavorite: boolean;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: Date | null;
  nextReviewAt: Date | null;
  reviewIntervalDays: number | null;
  savedAt: Date;
  vocabularyItem: { term: string };
  provenance: {
    id: string;
    skill: SavedVocabularyResponse["provenance"][number]["skill"];
    sourceKind: SavedVocabularyResponse["provenance"][number]["sourceKind"];
    lessonId: string;
    entryId: string | null;
    payload: unknown;
    encounteredAt: Date;
  }[];
};

function toResponse(row: SavedRow): SavedVocabularyResponse {
  return {
    id: row.id,
    term: row.vocabularyItem.term,
    clientItemId: row.clientItemId,
    status: row.status,
    difficulty: row.difficulty,
    note: row.userNote,
    isFavorite: row.isFavorite,
    reviewCount: row.reviewCount,
    correctCount: row.correctCount,
    wrongCount: row.wrongCount,
    lastReviewedAt: row.lastReviewedAt?.toISOString() ?? null,
    nextReviewAt: row.nextReviewAt?.toISOString() ?? null,
    reviewIntervalDays: row.reviewIntervalDays,
    savedAt: row.savedAt.toISOString(),
    provenance: row.provenance.map((entry) => ({
      id: entry.id,
      skill: entry.skill,
      sourceKind: entry.sourceKind,
      contentRef: { lessonId: entry.lessonId, entryId: entry.entryId },
      payload: entry.payload,
      encounteredAt: entry.encounteredAt.toISOString(),
    })),
  };
}
