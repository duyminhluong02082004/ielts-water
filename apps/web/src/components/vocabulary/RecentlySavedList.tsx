"use client";

import Link from "next/link";
import type { UnifiedVocabularyItem } from "../../lib/vocabulary/vocabularyData";
import { formatVocabularyActivityDate } from "../../lib/vocabulary/formatVocabularyDate";

type RecentlySavedListProps = {
  items: UnifiedVocabularyItem[];
};

// RD-21C: a compact glance list, not another full VocabularyCard grid —
// word, context where the item actually has one, lesson source, and when
// it was saved. Every field read here already exists on
// UnifiedVocabularyItem; nothing is fabricated for items that lack context.
export function RecentlySavedList({ items }: RecentlySavedListProps) {
  if (items.length === 0) return null;

  return (
    <section className="mb-8">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 mb-3">
        Vừa lưu gần đây
      </h2>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm divide-y divide-slate-100">
        {items.map((item) => (
          <Link
            key={`${item.sourceKind}-${item.lessonId}-${item.id}`}
            href={`/vocabulary?lessonId=${encodeURIComponent(item.lessonId)}`}
            className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {item.term}
              </p>
              {item.contextSentence && (
                <p className="text-xs text-slate-500 italic truncate">
                  &ldquo;{item.contextSentence}&rdquo;
                </p>
              )}
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                📍 {item.lessonTitle}
              </p>
            </div>

            <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 mt-0.5">
              {formatVocabularyActivityDate(item.savedAt)}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
