"use client";

import type { UnifiedVocabularyItem } from "../../lib/vocabulary/vocabularyData";
import type { VocabularyLearningState } from "../../lib/vocabulary/learningState";
import {
  LEARNING_STATE_COLLECTION_DESCRIPTIONS,
  LEARNING_STATE_LABELS,
} from "../../lib/vocabulary/learningStateCopy";

const LEARNING_STATE_ORDER: VocabularyLearningState[] = [
  "needs_attention",
  "still_learning",
  "getting_stronger",
  "mastered",
];

const CARD_STYLE: Record<
  VocabularyLearningState,
  { border: string; iconBg: string; icon: string; count: string }
> = {
  needs_attention: {
    border: "border-rose-200",
    iconBg: "bg-rose-50",
    icon: "🔴",
    count: "text-rose-700",
  },
  still_learning: {
    border: "border-blue-200",
    iconBg: "bg-blue-50",
    icon: "📘",
    count: "text-blue-700",
  },
  getting_stronger: {
    border: "border-amber-200",
    iconBg: "bg-amber-50",
    icon: "📈",
    count: "text-amber-700",
  },
  mastered: {
    border: "border-emerald-200",
    iconBg: "bg-emerald-50",
    icon: "✅",
    count: "text-emerald-700",
  },
};

type VocabularySmartCollectionsProps = {
  items: UnifiedVocabularyItem[];
  onSelectLearningState: (state: VocabularyLearningState) => void;
};

/**
 * VOC-06C: "Smart Collections" — four DERIVED views over the existing
 * saved-item list (VocabularyLearningState, from the canonical VOC-06B
 * derivation already computed once into item.learningState by the read
 * model), never a persisted folder/collection record and never a place a
 * learner can drag/move a word into. Clicking a card only changes the
 * Browse All filter below (via onSelectLearningState) — it never starts a
 * review session; review timing stays a separate, explicit action
 * (Today's Review).
 */
export function VocabularySmartCollections({
  items,
  onSelectLearningState,
}: VocabularySmartCollectionsProps) {
  const counts: Record<VocabularyLearningState, number> = {
    needs_attention: 0,
    still_learning: 0,
    getting_stronger: 0,
    mastered: 0,
  };
  for (const item of items) counts[item.learningState] += 1;

  return (
    <section className="mb-8">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-1">
        Tiến độ từ vựng
      </h2>
      <p className="text-xs text-slate-400 mb-3 max-w-2xl">
        Mức độ ghi nhớ hiện tại của từng từ — tách biệt với lịch ôn tập. Một
        từ &quot;Đã vững&quot; vẫn có thể đến hạn ôn lại.
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {LEARNING_STATE_ORDER.map((state) => {
          const style = CARD_STYLE[state];
          return (
            <button
              key={state}
              type="button"
              onClick={() => onSelectLearningState(state)}
              className={`text-left bg-white rounded-2xl border ${style.border} p-4 shadow-sm hover:shadow-md transition-all`}
            >
              <div
                className={`w-9 h-9 rounded-xl ${style.iconBg} flex items-center justify-center text-base mb-2`}
              >
                {style.icon}
              </div>
              <div className={`text-2xl font-black ${style.count}`}>
                {counts[state]}
              </div>
              <div className="text-sm font-bold text-slate-700 mb-1">
                {LEARNING_STATE_LABELS[state]}
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                {LEARNING_STATE_COLLECTION_DESCRIPTIONS[state]}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
