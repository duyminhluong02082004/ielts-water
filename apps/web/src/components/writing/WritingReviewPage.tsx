"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccountSaveBanner, useAccountSaveToastVisible } from "../content/AccountSaveBanner";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import type { WritingPrompt } from "../../types/writing.types";
import {
  deleteWritingSubmission,
  isSelfCheckTicked,
  loadWritingSubmission,
  mirrorWritingSubmission,
  saveWritingSelfReview,
  toggleSelfCheckTick,
  type WritingSelfCheckTick,
  type WritingSubmission,
} from "../../storage/writing/writingSubmissionStorage";
import { getAttempt, type AttemptResource } from "../../lib/api/attemptsClient";
import { getWritingRubricForTask } from "../../data/writing/writingRubricFramework";
import { countWords, countParagraphs } from "../../lib/writing/wordCount";
import { detectWritingSignals } from "../../lib/writing/ruleBasedFeedback";
import { formatTimer } from "../../lib/reading-exam/timerUtils";
import { WritingChart } from "./WritingChart";
import { EssayParagraphWithCorrections, WritingAiAssessment } from "./WritingAiAssessment";
import { UsedWordsPanel } from "../vocabulary/in-use/UsedWordsPanel";
import { SentenceUpgradeSection } from "./SentenceUpgradeSection";
import {
  getWritingAssessment,
  requestWritingAssessment,
  type AssessmentFailure,
  type WritingAssessment,
} from "../../lib/api/writingAssessmentClient";
import { getCategoryLabel, getTaskLabel } from "./writingLabels";

/** WRT-07 — maps a backend Attempt (skill=WRITING, one ESSAY response) back
 * onto the local WritingSubmission shape the Review UI already renders, so
 * this page needs no rendering changes, only a second data source. `mode`
 * (TIMED/UNTIMED) rides in `scopeConfig`, the one Attempt field that
 * survives submit — see attemptsClient.ts's startAttempt call in
 * WritingWorkspacePage. */
export function attemptToWritingSubmission(attempt: AttemptResource, prompt: WritingPrompt): WritingSubmission {
  const essay = attempt.responses.find((response) => response.responseType === "ESSAY");
  const text = essay?.userAnswer ?? "";
  const scopeConfig = attempt.scopeConfig as { mode?: string } | null;

  return {
    id: attempt.id,
    promptId: prompt.id,
    task: prompt.task,
    promptTitle: prompt.title,
    mode: scopeConfig?.mode === "UNTIMED" ? "UNTIMED" : "TIMED",
    text,
    wordCount: countWords(text),
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt ?? new Date().toISOString(),
    elapsedSeconds: attempt.timeSpentSeconds ?? 0,
  };
}

type WritingReviewPageProps = {
  prompt: WritingPrompt;
  submissionId: string;
};

const NOTES_AUTOSAVE_DELAY_MS = 600;

// WRT-04's Review screen, and the place WRT-01 §6 stops being a document.
//
// AI-03 adds one explicit exception, on the learner's request only: an AI
// assessment with AI-estimated criterion bands, labelled as an estimate and
// kept separate from the self-review below, which still never counts or
// scores anything.
//
// The whole screen is built on one rule, §6.4: the product never assigns a
// number, never says the learner missed something, and never dresses an
// objective signal as an assessment. So:
//
//   - the four criteria are questions the learner answers about their own
//     essay, and the ticks are their answers, not ours;
//   - nothing counts the ticks. There is no "3/5", no progress bar, no colour
//     that turns green when enough boxes are filled — a tally is a score with
//     the numbers filed off, and it would tell a learner they had "done well"
//     on evidence the product does not have;
//   - the word count and paragraph count are stated as facts, next to the
//     prompt's own minimum, and the learner draws the conclusion.
//
// WRT-05 adds objective signals and WRT-06 adds advisories. Neither is here.
const SERVER_ATTEMPT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function WritingReviewPage({ prompt, submissionId }: WritingReviewPageProps) {
  const { state: accountState } = useAccount();
  // While the "not saved to your account" toast shows, leave room under the page so it covers nothing.
  const toastShowing = useAccountSaveToastVisible("WRITING", submissionId);
  const [loaded, setLoaded] = useState(false);
  const [submission, setSubmission] = useState<WritingSubmission | null>(null);
  const [isBackendSourced, setIsBackendSourced] = useState(false);
  const [ticks, setTicks] = useState<WritingSelfCheckTick[]>([]);
  const [notes, setNotes] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const rubric = useMemo(() => getWritingRubricForTask(prompt.task), [prompt.task]);

  const latest = useRef({ ticks, notes });
  useEffect(() => {
    latest.current = { ticks, notes };
  }, [ticks, notes]);

  // WRT-07 — a signed-in learner's submission is fetched from the real
  // Attempts API first (works across devices/reloads); a guest, or an id
  // the backend doesn't recognise (a pre-WRT-07 local-only submission),
  // falls back to localStorage exactly as before. Waits for `accountState`
  // to leave "loading" first, so a guest is never shown a flash of "trying
  // the backend" — deferred like every other client read in this app, to
  // keep server and first client render identical.
  useEffect(() => {
    if (accountState.status === "loading") return;

    let cancelled = false;

    async function load() {
      // Local-only submissions (`wsub-…`) have no server copy: do not ask the API about them.
      if (accountState.status === "signed-in" && SERVER_ATTEMPT_ID.test(submissionId)) {
        const result = await getAttempt(submissionId);
        if (cancelled) return;

        if (result.ok && result.attempt.skill === "WRITING" && result.attempt.status === "SUBMITTED") {
          const mapped = attemptToWritingSubmission(result.attempt, prompt);
          mirrorWritingSubmission(mapped);
          // Re-read after mirroring: picks up any self-review already saved
          // locally on a previous visit to this same attempt.
          const effective = loadWritingSubmission(submissionId) ?? mapped;
          setSubmission(effective);
          setIsBackendSourced(true);
          setTicks(effective.selfReview?.ticks ?? []);
          setNotes(effective.selfReview?.notes ?? "");
          setLoaded(true);
          return;
        }
      }

      const existing = loadWritingSubmission(submissionId);
      if (cancelled) return;
      if (existing) {
        setSubmission(existing);
        setTicks(existing.selfReview?.ticks ?? []);
        setNotes(existing.selfReview?.notes ?? "");
      }
      setLoaded(true);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [submissionId, accountState.status, prompt]);

  // Notes autosave, debounced. Ticks save immediately instead — a tick is one
  // deliberate action and the learner should not have to wonder whether it
  // took, whereas debouncing prose avoids a write per keystroke.
  useEffect(() => {
    if (!loaded || !submission) return;
    if (notes === (submission.selfReview?.notes ?? "")) return;

    // "saving" is set inside the timeout, not in the effect body — a
    // synchronous setState there triggers cascading renders, which is what
    // the workspace's own autosave already learned to avoid.
    const timer = setTimeout(() => {
      setSaveState("saving");
      const updated = saveWritingSelfReview(submissionId, {
        ticks: latest.current.ticks,
        notes: latest.current.notes,
      });
      if (updated) {
        setSubmission(updated);
        setSaveState("saved");
      } else {
        setSaveState("idle");
      }
    }, NOTES_AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [notes, loaded, submission, submissionId]);

  // AI-03 — the AI assessment of a backend-stored essay. Read once; the AI
  // only runs when the learner asks, then this re-reads until it settles.
  const [assessment, setAssessment] = useState<WritingAssessment | null>(null);
  const [assessmentRequesting, setAssessmentRequesting] = useState(false);
  const [assessmentFailure, setAssessmentFailure] = useState<AssessmentFailure | null>(null);
  const [assessmentPoll, setAssessmentPoll] = useState(0);

  useEffect(() => {
    if (!isBackendSourced) return;
    let cancelled = false;
    void getWritingAssessment(submissionId).then((result) => {
      if (!cancelled && result.ok) setAssessment(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [isBackendSourced, submissionId, assessmentPoll]);

  const assessing = assessment?.status === "pending" || assessment?.status === "processing";
  useEffect(() => {
    if (!assessing) return;
    const timer = setTimeout(() => setAssessmentPoll((tick) => tick + 1), 3000);
    return () => clearTimeout(timer);
  }, [assessing, assessmentPoll]);

  async function onRequestAssessment() {
    setAssessmentRequesting(true);
    setAssessmentFailure(null);
    const result = await requestWritingAssessment(submissionId);
    setAssessmentRequesting(false);
    if (result.ok) setAssessment(result.data);
    else setAssessmentFailure(result.failure);
  }

  function onToggleTick(criterionId: WritingSelfCheckTick["criterionId"], questionIndex: number) {
    const next = toggleSelfCheckTick(ticks, criterionId, questionIndex);
    setTicks(next);

    const updated = saveWritingSelfReview(submissionId, { ticks: next, notes });
    if (updated) setSubmission(updated);
  }

  function onDelete() {
    if (!window.confirm("Xoá bài đã nộp này? Không thể hoàn tác.")) return;
    deleteWritingSubmission(submissionId);
    window.location.href = `/writing/${prompt.id}`;
  }

  if (!loaded) {
    return <div className="min-h-screen bg-slate-50" aria-busy="true" />;
  }

  // A submission id that resolves to nothing is a real state — a cleared
  // browser, a deleted row, a link from another device. It gets an honest
  // page rather than an empty review screen pretending to have an essay.
  if (!submission) {
    return (
      <main className="mx-auto min-h-screen max-w-2xl px-4 py-16">
        <h1 className="text-xl font-semibold text-slate-900">Không tìm thấy bài đã nộp</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Bài này không còn trên thiết bị hiện tại. Bài đã nộp được lưu ngay trong máy của bạn, nên
          nó sẽ không xuất hiện nếu bạn đã xoá dữ liệu trình duyệt, hoặc nếu bạn mở liên kết này
          trên một thiết bị khác.
        </p>
        <Link
          href={`/writing/${prompt.id}`}
          className="mt-6 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          Về đề bài
        </Link>
      </main>
    );
  }

  const paragraphs = countParagraphs(submission.text);
  const signals = detectWritingSignals(submission.text);

  return (
    <div className={`min-h-screen bg-slate-50 ${toastShowing ? "pb-48" : ""}`}>
      <AccountSaveBanner skill="WRITING" attemptId={submissionId} />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4">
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
            <h1 className="truncate text-base font-semibold text-slate-900">{submission.promptTitle}</h1>
          </div>
          <Link
            href={`/writing/${prompt.id}/submissions`}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Các lần đã nộp
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* Facts about the sitting. Stated, not judged (§6.4). */}
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {/* Two facts side by side, and the learner draws the conclusion.
              "Bạn viết 231 từ" is a fact; "bài quá ngắn" is a verdict, and
              §6.4 rules the second one out — so there is deliberately no
              branch here on whether the minimum was met. */}
          <Fact
            label="Số từ"
            value={String(submission.wordCount)}
            note={`Đề yêu cầu tối thiểu ${prompt.prompt.minWords} từ.`}
          />
          <Fact label="Số đoạn" value={String(paragraphs)} />
          <Fact
            label="Thời gian viết"
            value={formatTimer(submission.elapsedSeconds)}
            note={`Đề gợi ý ${prompt.prompt.recommendedMinutes} phút.`}
          />
          <Fact
            label="Điều kiện"
            value={submission.mode === "TIMED" ? "Có bấm giờ" : "Không bấm giờ"}
            note={formatSubmittedAt(submission.submittedAt)}
          />
        </section>

        {/* WRT-05/06 — objective signals, stated the same way as the Fact
            tiles above: what was detected, never what it means. */}
        {signals.length > 0 ? (
          <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Phát hiện trong bài viết</h2>
            <ul className="mt-3 space-y-1.5">
              {signals.map((signal) => (
                <li key={signal.id} className="text-sm leading-relaxed text-slate-700">
                  {signal.label}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {assessment?.aiAvailable ? (
          <WritingAiAssessment
            assessment={assessment}
            requesting={assessmentRequesting}
            failure={assessmentFailure}
            rubric={rubric.criteria}
            onRequest={() => void onRequestAssessment()}
          />
        ) : null}

        {/* VOC-11: saved words used in this essay. */}
        {isBackendSourced ? <UsedWordsPanel attemptId={submissionId} context="writing" /> : null}

        {/* WRT-10: one sentence at a time, rewritten at two higher bands. */}
        {isBackendSourced ? (
          <SentenceUpgradeSection attemptId={submissionId} corrections={assessment?.result?.languageCorrections ?? []} />
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* --- the essay, and the prompt it answers ------------------- */}
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Bài viết của bạn</h2>
              <p className="mt-1 text-xs text-slate-500">
                Bài đã nộp không sửa được — đây là bản bạn đã viết trong điều kiện bạn chọn.
              </p>
              <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-slate-800">
                {submission.text.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-wrap">
                    {assessment?.result ? (
                      <EssayParagraphWithCorrections text={paragraph} corrections={assessment.result.languageCorrections} />
                    ) : (
                      paragraph
                    )}
                  </p>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Đề bài</h2>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
                {prompt.prompt.text}
              </p>
              <p className="mt-3 text-sm italic text-slate-500">{prompt.prompt.instruction}</p>
              {prompt.task === 1 ? (
                <div className="mt-4">
                  <WritingChart chart={prompt.chart} />
                </div>
              ) : null}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Ghi chú của bạn</h2>
              <p className="mt-1 text-xs text-slate-500">
                Bạn tự nhận xét bài của mình. Không ai khác đọc phần này.
              </p>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={6}
                placeholder="Lần sau mình sẽ…"
                className="mt-3 w-full resize-y rounded-lg border border-slate-300 p-3 text-sm leading-relaxed text-slate-800 outline-none focus:border-slate-500"
              />
              <p className="mt-2 h-4 text-xs text-slate-400" aria-live="polite">
                {saveState === "saving" ? "Đang lưu…" : saveState === "saved" ? "Đã lưu" : ""}
              </p>
            </section>
          </div>

          {/* --- the framework ------------------------------------------- */}
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Đề này yêu cầu gì</h2>
              <ul className="mt-3 space-y-2">
                {prompt.guidance.requirements.map((requirement, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                    <span aria-hidden className="mt-0.5 text-slate-400">
                      •
                    </span>
                    <span>{requirement}</span>
                  </li>
                ))}
              </ul>

              {prompt.task === 1 && prompt.guidance.keyFeatures ? (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Những điểm trong dữ liệu thường được nhắc tới
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {prompt.guidance.keyFeatures.map((feature, index) => (
                      <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                        <span aria-hidden className="mt-0.5 text-slate-400">
                          •
                        </span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Tự đọc lại bài theo bốn tiêu chí</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Đây là bốn tiêu chí giám khảo IELTS dùng, đặt ở đây như một cách để bạn đọc lại bài
                của chính mình. Các câu hỏi bên dưới bạn tự trả lời bằng cách đọc lại bài —{" "}
                <strong className="font-medium text-slate-600">phần tự đọc lại này không chấm điểm</strong>
                {assessment?.aiAvailable ? " (khác với phần chấm bằng AI ở trên)" : ""}. Đánh dấu là ghi chú
                của bạn, không phải kết quả đánh giá.
              </p>

              <div className="mt-4 space-y-4">
                {rubric.criteria.map((criterion) => (
                  <details
                    key={criterion.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <summary className="cursor-pointer text-sm font-medium text-slate-900">
                      {criterion.nameVi}{" "}
                      <span className="font-normal text-slate-500">({criterion.name})</span>
                    </summary>

                    <p className="mt-3 text-sm leading-relaxed text-slate-700">
                      {criterion.examinerLooksFor}
                    </p>

                    <ul className="mt-4 space-y-2">
                      {criterion.selfCheckQuestions.map((question, index) => {
                        const checked = isSelfCheckTicked(submission.selfReview, criterion.id, index);
                        return (
                          <li key={index}>
                            <label className="flex cursor-pointer gap-3 text-sm leading-relaxed text-slate-700">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => onToggleTick(criterion.id, index)}
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
                              />
                              <span>{question}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-4 border-t border-slate-200 pt-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Mức cao hơn khác ở đâu
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {criterion.bandDistinctions}
                      </p>
                    </div>
                  </details>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900">Một cách triển khai</h2>
              <p className="mt-1 text-xs text-slate-500">
                Gợi ý về <em>chức năng</em> từng đoạn, không phải nội dung — và không phải bài mẫu.
              </p>
              <ol className="mt-3 space-y-2">
                {prompt.guidance.outline.map((step, index) => (
                  <li key={index} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                    <span className="mt-0.5 text-xs font-semibold text-slate-400">{index + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Vài hướng ý tưởng
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Cố tình chưa đầy đủ — phần còn lại là việc của bạn.
                </p>
                <ul className="mt-2 space-y-2">
                  {prompt.guidance.keyIdeas.map((idea, index) => (
                    <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                      <span aria-hidden className="mt-0.5 text-slate-400">
                        •
                      </span>
                      <span>{idea}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-6">
          <Link
            href={`/writing/${prompt.id}`}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Viết lại đề này
          </Link>
          {isBackendSourced ? (
            <p className="text-xs text-slate-500">Bài đã nộp và lưu trên tài khoản của bạn.</p>
          ) : (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Xoá bài này
            </button>
          )}
        </div>
      </main>
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
      {note ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{note}</p> : null}
    </div>
  );
}

export function formatSubmittedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
