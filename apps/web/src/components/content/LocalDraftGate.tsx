"use client";

import { useEffect, useState, type ReactNode } from "react";
import { hasDraftBegunBefore } from "../../lib/content/localDraftLookup";

type Props = {
  skill: "READING" | "LISTENING" | "WRITING";
  slug: string;
  /** ISO time the 24 h window after the hide ends. */
  until: string;
  /** A time just before the hide (the API's `graceStartMarker`): only drafts begun before it count. */
  marker: string;
  /** What to show a visitor with no draft on this device ("Bài này đang tạm ẩn"). */
  fallback: ReactNode;
  children: ReactNode;
};

function hasLocalDraft(skill: Props["skill"], slug: string, marker: string): boolean {
  try {
    // marker = hiddenAt - 1 s
    return hasDraftBegunBefore(skill, slug, window.localStorage, Date.parse(marker) + 1000);
  } catch {
    return false;
  }
}

/**
 * ADM-02 — a lesson hidden while the learner was working on it. The draft lives in this browser until submit, so
 * the page checks local storage: with a draft, the learner may finish and submit within 24 h of the hide (the
 * API accepts an attempt that began before the hide); without one, they see the friendly "tạm ẩn" page.
 */
export function LocalDraftGate({ skill, slug, until, marker, fallback, children }: Props) {
  const [state, setState] = useState<"checking" | "draft" | "none">("checking");

  useEffect(() => {
    const timer = window.setTimeout(() => setState(hasLocalDraft(skill, slug, marker) ? "draft" : "none"), 0);
    return () => window.clearTimeout(timer);
  }, [skill, slug, marker]);

  if (state === "checking") return null;
  if (state === "none") return <>{fallback}</>;
  const deadline = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(new Date(until));
  return (
    <>
      <div role="status" className="bg-amber-100 px-4 py-1.5 text-center text-sm font-semibold text-amber-900">
        Bài này vừa bị ẩn; bạn vẫn có thể hoàn thành và nộp bài đang làm (đến {deadline}).
      </div>
      {children}
    </>
  );
}
