import Link from "next/link";
import type { ProgressHistoryItem } from "../../lib/api/progressClient";
import { SKILL_META, describeActivity, describeResult, formatRelativeTime, formatStudyTime, reviewHref } from "./progressLabels";

/** One row per submitted attempt — shared by Recent activity and History. */
export function ActivityList({ items, detailed = false }: { items: ProgressHistoryItem[]; detailed?: boolean }) {
  return (
    <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
      {items.map((item) => {
        const meta = SKILL_META[item.skill];
        const href = reviewHref(item);
        const body = (
          <div className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2.5 py-0.5 font-black ${meta.soft} ${meta.text}`}>{meta.label}</span>
                <span className="font-bold text-slate-500">{describeActivity(item)}</span>
              </div>
              <p className="mt-1 truncate text-sm font-bold text-slate-950">{item.title ?? "Nội dung không còn trên hệ thống"}</p>
              <p className="mt-0.5 text-sm text-slate-600">{describeResult(item)}</p>
              {detailed ? (
                <p className="mt-1 text-xs text-slate-500">
                  {[
                    item.accuracy !== null ? `Độ chính xác ${item.accuracy}%` : null,
                    item.bandEstimate !== null ? `Band ${item.bandEstimate}` : null,
                    item.speakingSeconds ? `Nói ${formatStudyTime(item.speakingSeconds)}` : null,
                    item.timeSpentSeconds ? `Thời gian ${formatStudyTime(item.timeSpentSeconds)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
            <time dateTime={item.submittedAt} className="shrink-0 text-xs text-slate-500" title={new Date(item.submittedAt).toLocaleString("vi-VN")}>
              {formatRelativeTime(item.submittedAt)}
            </time>
          </div>
        );
        return (
          <li key={item.attemptId}>
            {href ? (
              <Link href={href} className="block transition hover:bg-slate-50">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ol>
  );
}
