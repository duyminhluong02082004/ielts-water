/**
 * VOC-08 Foundation A — local, opaque, device-only identity generation.
 *
 * These IDs are device-local only and are never promoted on a future sync
 * (per `PLAT-02`, already decided: server-assigned UUIDv7, generated in the
 * application layer, with local IDs explicitly not promoted). They do not
 * need to look like a UUID or match any backend convention — only stay
 * opaque and stable on this device until a later task replaces them.
 *
 * Never derive identity from: an authored content id, a lesson id,
 * selected text, `normalizedTerm`, or a source path. This factory is the
 * only source of new identity for a `SavedVocabularyItem`/
 * `VocabularyProvenance` row.
 *
 * Format follows the repo's own existing convention — the same shape
 * already used independently by `createManualLexiconSelectionId`
 * (manualLexiconStorage.ts), `createVocabReviewLogId`
 * (vocabReviewStorage.ts), and `createVocabPackId` (vocabPackBuilder.ts) —
 * rather than the weaker `${lessonId}-${Date.now()}` pattern found in
 * `createReadingAttemptId` (attemptUtils.ts), which has no random
 * component and is not a safe model to copy.
 */
export type LocalIdFactory = () => string;

export function createDefaultLocalIdFactory(prefix: string): LocalIdFactory {
  return () =>
    `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
