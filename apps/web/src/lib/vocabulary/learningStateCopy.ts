import type {
  VocabularyLearningState,
  VocabularyLearningStateReason,
} from "./learningState";

/**
 * VOC-06C: the only place Vietnamese learner-facing copy for a learning
 * state lives — deriveVocabularyLearningState (learningState.ts) returns
 * semantic state/reason codes only, deliberately free of display strings,
 * so this mapping can be edited/polished without touching derivation logic
 * at all. "Đã thuộc" is deliberately NOT reused here for `mastered`: that
 * label already exists as SavedLexiconStatus's old label (still shown
 * nowhere new — VocabularyCard no longer reads `status` for its badge) and
 * implies permanence this state does not have (mastered is reversible).
 */
export const LEARNING_STATE_LABELS: Record<VocabularyLearningState, string> = {
  needs_attention: "Cần chú ý",
  still_learning: "Đang học",
  getting_stronger: "Đang củng cố",
  mastered: "Đã vững",
};

export const LEARNING_STATE_BADGE_CLASSES: Record<
  VocabularyLearningState,
  string
> = {
  needs_attention: "bg-rose-50 text-rose-700 border-rose-200",
  still_learning: "bg-blue-50 text-blue-700 border-blue-200",
  getting_stronger: "bg-amber-50 text-amber-700 border-amber-200",
  mastered: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

/**
 * A one-line "why" for a state, answering the learner's most likely
 * question about it. `reviewCount` lets the "insufficient evidence" reason
 * (shared by "never reviewed" and "reviewed but not yet stable" — VOC-06B
 * deliberately does not split these into separate domain states) pick
 * different, honest copy for each case without inventing a new state.
 */
export function getLearningStateExplanation({
  reason,
  reviewCount,
}: {
  reason: VocabularyLearningStateReason;
  reviewCount: number;
}): string {
  switch (reason) {
    case "last_review_again":
      return "Bạn chưa nhớ được từ này ở lượt ôn gần nhất.";
    case "mastery_interval_reached":
      return "Từ đã đạt khoảng ôn dài nhờ các lượt ôn thành công liên tiếp. Từ vẫn có thể quay lại đến hạn ôn sau này.";
    case "consecutive_successful_reviews":
      return "Bạn đã nhớ tốt từ này qua các lượt ôn gần đây và khoảng ôn đang tăng dần.";
    case "insufficient_learning_evidence":
      return reviewCount === 0
        ? "Chưa có lượt ôn nào — hãy bắt đầu ôn để xây dựng trí nhớ."
        : "Chưa đủ bằng chứng cho thấy bạn đã nhớ ổn định.";
    default:
      return "";
  }
}

/**
 * The Smart Collections section's short per-card copy (VOC-06C §5/§6) —
 * intentionally a bit more compact than getLearningStateExplanation's
 * per-word copy, since this describes an entire collection, not one word.
 */
export const LEARNING_STATE_COLLECTION_DESCRIPTIONS: Record<
  VocabularyLearningState,
  string
> = {
  needs_attention:
    "Những từ bạn chưa nhớ được ở lượt ôn gần nhất.",
  still_learning:
    "Từ mới hoặc chưa đủ bằng chứng cho thấy đã nhớ ổn định.",
  getting_stronger:
    "Đang nhớ tốt dần qua các lượt ôn liên tiếp gần đây.",
  mastered:
    "Đã đạt khoảng ôn dài — vẫn có thể quay lại đến hạn ôn sau này.",
};
