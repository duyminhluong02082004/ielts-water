"use client";

import Link from "next/link";
import type { LessonVocabularyGroup } from "../../lib/vocabulary/lessonVocabularyGroups";
import { formatVocabularyActivityDate } from "../../lib/vocabulary/formatVocabularyDate";

type LessonVocabularyCardProps = {
  group: LessonVocabularyGroup;
};

// RD-21C: a derived UI collection card — nothing here is persisted beyond
// the group already computed from existing SavedLexiconItem/
// ManualLexiconSelection provenance. Opening it reuses RD-21B's own
// ?lessonId= deep link, now landing on RD-21C's contextual lesson surface
// instead of just seeding the Browse All filter.
export function LessonVocabularyCard({ group }: LessonVocabularyCardProps) {
  const hasDue = group.dueCount > 0;

  return (
    <Link
      href={`/vocabulary?lessonId=${encodeURIComponent(group.lessonId)}`}
      className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm hover:shadow-md hover:border-cyan-200 transition-all flex flex-col gap-2"
    >
      <h3
        className="text-sm font-bold text-slate-900 line-clamp-2"
        title={group.lessonTitle}
      >
        {group.lessonTitle}
      </h3>

      <p className="text-xs text-slate-500">{group.savedCount} từ đã lưu</p>

      {hasDue ? (
        <p className="text-xs font-semibold text-cyan-700">
          🗓️ {group.dueCount} từ đến hạn ôn
        </p>
      ) : (
        <p className="text-xs text-slate-400">Chưa có từ nào đến hạn</p>
      )}

      {group.lastActivityAt && (
        <p className="text-[11px] text-slate-400 mt-0.5">
          Hoạt động gần nhất: {formatVocabularyActivityDate(group.lastActivityAt)}
        </p>
      )}

      <span className="text-xs font-semibold text-cyan-700 mt-1">
        Mở bộ từ →
      </span>
    </Link>
  );
}
