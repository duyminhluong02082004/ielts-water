"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import type { WritingPrompt } from "../../types/writing.types";
import {
  listWritingSubmissionsForPrompt,
  WRITING_SUBMISSIONS_CHANGED_EVENT,
  type WritingSubmission,
} from "../../storage/writing/writingSubmissionStorage";
import { formatTimer } from "../../lib/reading-exam/timerUtils";
import { attemptToWritingSubmission, formatSubmittedAt } from "./WritingReviewPage";
import { useAccount } from "../auth/AccountProvider";
import { listAttempts } from "../../lib/api/attemptsClient";
import { getCategoryLabel, getTaskLabel } from "./writingLabels";

type WritingSubmissionsPageProps = {
  prompt: WritingPrompt;
};

// WRT-04 — every time this learner has answered this prompt, newest first.
//
// Per prompt rather than one global list, because the question a learner asks
// here is "how did I do this one before", and sitting the same prompt twice is
// the practice the product is for. A cross-prompt view belongs with PROG-01,
// which owns progress as a subject.
//
// No trend line, no comparison between sittings, no "better/worse" — the
// product cannot read the essays, so it has nothing to compare (WRT-01 §6.4).
// What it can show honestly is what happened each time: when, how long, under
// what conditions, how many words, and whether the learner left themselves
// any notes.
export function WritingSubmissionsPage({ prompt }: WritingSubmissionsPageProps) {
  const [loaded, setLoaded] = useState(false);
  const [localSubmissions, setLocalSubmissions] = useState<WritingSubmission[]>([]);
  const [accountLoad, setAccountLoad] = useState<{ userId: string; promptId: string; items: WritingSubmission[]; failed: boolean } | null>(null);
  const { state: accountState } = useAccount();
  const signedIn = accountState.status === "signed-in";
  const userId = accountState.status === "signed-in" ? accountState.account.id : null;
  // Account entries only count while signed in; "loading" lasts until the account list for this prompt arrived.
  const accountReady = userId !== null && accountLoad?.userId === userId && accountLoad.promptId === prompt.id;
  const accountSubmissions = accountReady ? accountLoad.items : [];
  const accountFailed = accountReady && accountLoad.failed;
  const accountLoading = accountState.status === "loading" || (signedIn && !accountReady);

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    void (async () => {
      const found: WritingSubmission[] = [];
      let cursor: string | undefined;
      let failed = false;
      // The list endpoint has no per-prompt filter, so page through the
      // learner's submitted Writing attempts and keep this prompt's.
      for (let page = 0; page < 10; page += 1) {
        const result = await listAttempts({ skill: "WRITING", status: "SUBMITTED", cursor, limit: 50 });
        if (!result.ok) {
          failed = true;
          break;
        }
        for (const attempt of result.items) {
          if (attempt.contentRef.lessonId === prompt.id) found.push(attemptToWritingSubmission(attempt, prompt));
        }
        if (!result.nextCursor) break;
        cursor = result.nextCursor;
      }
      if (!cancelled) setAccountLoad({ userId, promptId: prompt.id, items: found, failed });
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, prompt]);

  // Account copies win; a local entry is dropped when it is the same
  // sitting (same word count, submitted within a few seconds).
  const accountIds = new Set(accountSubmissions.map((s) => s.id));
  const submissions = [
    ...accountSubmissions,
    ...localSubmissions.filter(
      (local) =>
        !accountIds.has(local.id) &&
        !accountSubmissions.some(
          (remote) =>
            remote.wordCount === local.wordCount &&
            Math.abs(Date.parse(remote.submittedAt) - Date.parse(local.submittedAt)) < 10_000,
        ),
    ),
  ].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));

  useEffect(() => {
    const read = () => {
      setLocalSubmissions(listWritingSubmissionsForPrompt(prompt.id));
      setLoaded(true);
    };

    const timer = setTimeout(read, 0);
    window.addEventListener(WRITING_SUBMISSIONS_CHANGED_EVENT, read);

    return () => {
      clearTimeout(timer);
      window.removeEventListener(WRITING_SUBMISSIONS_CHANGED_EVENT, read);
    };
  }, [prompt.id]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4">
          <div className="flex items-center gap-3 text-sm">
            <BrandHomeLink className="font-bold text-slate-900 hover:text-cyan-800" />
            <Link href={`/writing/${prompt.id}`} className="text-slate-500 hover:text-slate-900">
              ← Đề bài
            </Link>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-slate-400">
              {getTaskLabel(prompt.task)} · {getCategoryLabel(prompt)}
            </p>
            <h1 className="truncate text-base font-semibold text-slate-900">{prompt.title}</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        <h2 className="text-lg font-semibold text-slate-900">Các lần bạn đã nộp</h2>
        <p className="mt-1 text-sm text-slate-500">
          {signedIn
            ? "Gồm các bài đã lưu trên tài khoản của bạn và bài lưu trong máy này."
            : "Bài đã nộp được lưu trong máy của bạn. Đăng nhập để lưu bài trên tài khoản."}
        </p>

        {accountFailed ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Chưa tải được các bài đã lưu trên tài khoản. Danh sách dưới đây chỉ gồm bài lưu trong máy này; hãy tải lại trang để thử lại.
          </p>
        ) : null}

        {!loaded || accountLoading ? (
          <div className="mt-6 h-24" aria-busy="true" />
        ) : submissions.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Bạn chưa nộp bài nào cho đề này.</p>
            <Link
              href={`/writing/${prompt.id}`}
              className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Bắt đầu viết
            </Link>
          </div>
        ) : (
          <ol className="mt-6 space-y-3">
            {submissions.map((submission, index) => (
              <li key={submission.id}>
                <Link
                  href={`/writing/${prompt.id}/submissions/${submission.id}`}
                  className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-400"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">
                      {/* Counted from the end so the newest keeps the highest
                          number as the list grows — an ordinal, not a rank. */}
                      Lần thứ {submissions.length - index}
                    </p>
                    <p className="text-xs text-slate-500">{formatSubmittedAt(submission.submittedAt)}</p>
                  </div>

                  <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
                    <div className="flex gap-1">
                      <dt className="text-slate-400">Số từ:</dt>
                      <dd>{submission.wordCount}</dd>
                    </div>
                    <div className="flex gap-1">
                      <dt className="text-slate-400">Thời gian viết:</dt>
                      <dd>{formatTimer(submission.elapsedSeconds)}</dd>
                    </div>
                    <div className="flex gap-1">
                      <dt className="text-slate-400">Điều kiện:</dt>
                      <dd>{submission.mode === "TIMED" ? "Có bấm giờ" : "Không bấm giờ"}</dd>
                    </div>
                  </dl>

                  {/* Whether notes exist, not how many boxes were ticked. A
                      tick count would read as a score (WRT-01 §6.4). */}
                  {submission.selfReview?.notes.trim() ? (
                    <p className="mt-3 line-clamp-2 text-xs italic leading-relaxed text-slate-500">
                      Ghi chú của bạn: {submission.selfReview.notes}
                    </p>
                  ) : null}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
}
