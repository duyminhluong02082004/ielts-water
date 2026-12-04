"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
import { useAccount } from "../auth/AccountProvider";
import type { WritingPrompt } from "../../types/writing.types";
import {
  clearWritingDraft,
  loadWritingDraft,
  saveWritingDraft,
  type WritingDraft,
  type WritingDraftMode,
} from "../../storage/writing/writingDraftStorage";
import { saveWritingSubmission } from "../../storage/writing/writingSubmissionStorage";
import { startAttempt, submitAttempt } from "../../lib/api/attemptsClient";
import { markAccountSaveFailed } from "../../lib/content/accountSaveNotice";
import { writingStartRequest } from "../../lib/content/startRequests";
import { countWords } from "../../lib/writing/wordCount";
import { TargetWordsPanel } from "../vocabulary/in-use/TargetWordsPanel";
import { formatTimer } from "../../lib/reading-exam/timerUtils";
import { WritingChart } from "./WritingChart";
import { getCategoryLabel, getTaskLabel, getTopicLabel } from "./writingLabels";

type WritingWorkspacePageProps = {
  prompt: WritingPrompt;
};

const AUTOSAVE_DELAY_MS = 600;
const ELAPSED_PERSIST_EVERY_S = 10;

type SaveState = "idle" | "saving" | "saved";

// The Writing workspace — WRT-03. Editor, timer, live word count, prompt
// display, local-first drafts — and, since WRT-04, submit.
//
// WRT-03 shipped deliberately without a submit button: one that led nowhere
// would have violated the Product Truth Principle. WRT-04 is the task that
// gave it somewhere to lead, so the button exists now and the note promising
// it has gone.
export function WritingWorkspacePage({ prompt }: WritingWorkspacePageProps) {
  const { state: accountState } = useAccount();
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<WritingDraft | null>(null);
  const [text, setText] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [showRequirements, setShowRequirements] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Latest values for the unmount / beforeunload save, without re-binding
  // those listeners on every keystroke. Written in an effect, not during
  // render, per react-hooks/refs.
  const latest = useRef({ draft, text, elapsedSeconds });
  // Set synchronously by submitEssay, before it clears the draft and
  // navigates. Every draft-writing path checks it, because submit clears the
  // draft and then leaves the page — which fires `beforeunload` and unmounts
  // the component, both of which would otherwise re-save the draft that was
  // just deleted and resurrect it behind the learner. A ref and not state:
  // `window.location.href` does not wait for a re-render.
  const submitted = useRef(false);
  useEffect(() => {
    latest.current = { draft, text, elapsedSeconds };
  }, [draft, text, elapsedSeconds]);

  // --- load ---------------------------------------------------------------
  useEffect(() => {
    // Deferred read, same as VocabularyPage: keeps server and first client
    // render identical, and keeps the state write out of the effect body.
    const timer = setTimeout(() => {
      const existing = loadWritingDraft(prompt.id);
      if (existing) {
        setDraft(existing);
        setText(existing.text);
        setElapsedSeconds(existing.elapsedSeconds);
      }
      setLoaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [prompt.id]);

  // --- tick ---------------------------------------------------------------
  // Depends on whether a sitting exists, not on the draft object — every
  // autosave replaces that object, and re-creating the interval on each one
  // would restart its one-second countdown and quietly lose time.
  const hasDraft = draft !== null;
  useEffect(() => {
    if (!hasDraft) return;
    const interval = setInterval(() => {
      setElapsedSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [hasDraft]);

  // --- autosave text ------------------------------------------------------
  useEffect(() => {
    if (!draft || submitted.current) return;
    if (text === draft.text) return;
    const timer = setTimeout(() => {
      setSaveState("saving");
      const saved = saveWritingDraft({
        promptId: prompt.id,
        mode: draft.mode,
        text,
        startedAt: draft.startedAt,
        elapsedSeconds: latest.current.elapsedSeconds,
      });
      setDraft(saved);
      setSaveState("saved");
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, draft, prompt.id]);

  // --- persist elapsed periodically and on leave --------------------------
  useEffect(() => {
    if (!draft || submitted.current) return;
    if (elapsedSeconds === 0 || elapsedSeconds % ELAPSED_PERSIST_EVERY_S !== 0) return;
    saveWritingDraft({
      promptId: prompt.id,
      mode: draft.mode,
      text: latest.current.text,
      startedAt: draft.startedAt,
      elapsedSeconds,
    });
  }, [elapsedSeconds, draft, prompt.id]);

  useEffect(() => {
    const persist = () => {
      if (submitted.current) return;
      const { draft: d, text: t, elapsedSeconds: e } = latest.current;
      if (!d) return;
      saveWritingDraft({
        promptId: prompt.id,
        mode: d.mode,
        text: t,
        startedAt: d.startedAt,
        elapsedSeconds: e,
      });
    };
    window.addEventListener("beforeunload", persist);
    return () => {
      window.removeEventListener("beforeunload", persist);
      persist();
    };
  }, [prompt.id]);

  // --- actions ------------------------------------------------------------
  function start(mode: WritingDraftMode) {
    const created = saveWritingDraft({
      promptId: prompt.id,
      mode,
      text: "",
      startedAt: new Date().toISOString(),
      elapsedSeconds: 0,
    });
    setDraft(created);
    setText("");
    setElapsedSeconds(0);
    setSaveState("saved");
  }

  function discard() {
    if (!window.confirm("Xoá bản nháp này và bắt đầu lại từ đầu?")) return;
    clearWritingDraft(prompt.id);
    setDraft(null);
    setText("");
    setElapsedSeconds(0);
    setSaveState("idle");
  }

  /**
   * WRT-04's submit, extended by WRT-07 for a signed-in learner: the essay
   * is saved through the real Attempts API (skill: "WRITING", one ESSAY
   * response holding the whole text — WRT-01 §7) so it survives a cleared
   * browser or a different device, and the learner is routed to the Review
   * screen at the real attempt id. A guest, or a signed-in save that fails
   * (network/API error), falls through to the original local-only path
   * unchanged — a failed backend save must never look like a failed submit,
   * same principle `saveWritingSubmission` returning `null` already used.
   *
   * Order still matters for the local path: write the submission, confirm
   * it was written, and only then clear the draft — clearing first would
   * destroy an essay to report a success that did not happen.
   */
  async function submitEssay() {
    if (!draft || submitting) return;

    const essay = text.trim();
    if (essay.length === 0) return;

    setSubmitting(true);
    setSubmitError(null);

    let accountSaveFailed = false;
    if (accountState.status === "signed-in") {
      const started = await startAttempt(writingStartRequest({ promptId: prompt.id, draftMode: draft.mode, draftStartedAt: draft.startedAt }));

      let signedOut = !started.ok && started.failure.kind === "not_authenticated";
      if (started.ok) {
        const submittedResult = await submitAttempt(started.attempt.id, {
          submittedAt: new Date().toISOString(),
          timeSpentSeconds: elapsedSeconds,
          responses: [{ responseType: "ESSAY", userAnswer: essay }],
        });

        if (submittedResult.ok) {
          submitted.current = true;
          clearWritingDraft(prompt.id);
          window.location.href = `/writing/${prompt.id}/submissions/${submittedResult.attempt.id}`;
          return;
        }
        signedOut = submittedResult.failure.kind === "not_authenticated";
      }
      // Fall through to the local-only path below — the essay is not lost,
      // it just isn't synced this time. The learner is told on the review page.
      // A 401 (the session ended) is not reported as a save failure, same as Reading.
      accountSaveFailed = !signedOut;
    }

    const submission = saveWritingSubmission({
      promptId: prompt.id,
      task: prompt.task,
      promptTitle: prompt.title,
      mode: draft.mode,
      text: essay,
      // The count the learner was shown in the top bar, not a fresh one.
      wordCount: countWords(essay),
      startedAt: draft.startedAt,
      elapsedSeconds,
    });

    if (!submission) {
      setSubmitting(false);
      setSubmitError(
        "Không lưu được bài nộp trên thiết bị này, nên bài chưa được nộp. Bản nháp của bạn vẫn còn — hãy thử lại, hoặc sao chép bài ra chỗ khác trước khi thử tiếp.",
      );
      return;
    }

    // Set before the clear, not after: the navigation below fires
    // `beforeunload` and unmounts this component, and both of those paths
    // save the draft.
    submitted.current = true;

    // Only now. BE-02 §2.2 makes the same move server-side: submitting clears
    // the draft, because a draft is the unfinished half of an attempt and it
    // stops existing once the attempt is finished.
    clearWritingDraft(prompt.id);
    if (accountSaveFailed) markAccountSaveFailed("WRITING", submission.id);
    window.location.href = `/writing/${prompt.id}/submissions/${submission.id}`;
  }

  // --- derived ------------------------------------------------------------
  const words = countWords(text);
  const limitSeconds = prompt.prompt.recommendedMinutes * 60;
  const remaining = limitSeconds - elapsedSeconds;
  const isTimed = draft?.mode === "TIMED";
  const isOverrun = isTimed && remaining < 0;
  // Gentle, non-blocking warnings — never a hard stop (WRT-01 Decision #4:
  // timed mode records overrun, it never force-submits).
  const remainingWarning =
    isTimed && !isOverrun
      ? remaining <= 60
        ? "Còn 1 phút"
        : remaining <= 300
          ? "Còn 5 phút"
          : remaining <= 600
            ? "Còn 10 phút"
            : null
      : null;

  if (!loaded) {
    return <div className="min-h-screen bg-slate-50" aria-busy="true" />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <TopBar
        prompt={prompt}
        timerText={
          !draft
            ? "—"
            : isTimed
              ? isOverrun
                ? `+${formatTimer(-remaining)} quá giờ`
                : formatTimer(remaining)
              : formatTimer(elapsedSeconds)
        }
        timerTone={isOverrun ? "overrun" : remainingWarning ? "warning" : isTimed ? "timed" : "untimed"}
        remainingWarning={draft ? remainingWarning : null}
        words={words}
        minWords={prompt.prompt.minWords}
        saveState={draft ? saveState : "idle"}
      />

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-cyan-50 px-2.5 py-1 font-semibold text-cyan-800">
                {getTaskLabel(prompt.task)}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                {getCategoryLabel(prompt)}
              </span>
              <span className="self-center text-slate-500">
                {getTopicLabel(prompt.topic)}
              </span>
            </div>
            <p className="text-base font-semibold leading-relaxed text-slate-900">
              {prompt.prompt.text}
            </p>
            <p className="mt-3 text-sm italic leading-relaxed text-slate-600">
              {prompt.prompt.instruction}
            </p>
            <p className="mt-3 text-xs text-slate-500">
              Nên dành khoảng {prompt.prompt.recommendedMinutes} phút · viết ít nhất{" "}
              {prompt.prompt.minWords} từ
            </p>
          </section>

          {prompt.task === 1 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <WritingChart chart={prompt.chart} />
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setShowRequirements((open) => !open)}
              aria-expanded={showRequirements}
              className="flex w-full items-center justify-between px-5 py-3 text-left text-sm font-semibold text-slate-800"
            >
              Đề này yêu cầu gì?
              <span aria-hidden className="text-slate-400">
                {showRequirements ? "−" : "+"}
              </span>
            </button>
            {showRequirements && (
              <ul className="space-y-2 border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-700">
                {prompt.guidance.requirements.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-600" />
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* VOC-11: words the learner is learning, ticked off as they use them. */}
          <TargetWordsPanel context="writing" text={draft ? text : undefined} />
        </aside>

        <section className="flex flex-col">
          {!draft ? (
            <StartPanel prompt={prompt} onStart={start} />
          ) : (
            <>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                spellCheck={false}
                aria-label="Bài viết của bạn"
                placeholder="Bắt đầu viết ở đây…"
                className="min-h-[60vh] flex-1 resize-y rounded-2xl border border-slate-200 bg-white p-5 font-serif text-[17px] leading-8 text-slate-900 shadow-sm outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Bản nháp được lưu tự động trên trình duyệt này.{" "}
                  <Link
                    href={`/writing/${prompt.id}/submissions`}
                    className="font-medium text-slate-600 underline-offset-2 hover:text-cyan-800 hover:underline"
                  >
                    Các lần đã nộp
                  </Link>
                </span>
                <button
                  type="button"
                  onClick={discard}
                  className="font-medium text-slate-500 underline-offset-2 hover:text-rose-700 hover:underline"
                >
                  Xoá bản nháp, làm lại
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <p className="text-xs leading-relaxed text-slate-500">
                  {/* Below the minimum this states both numbers and stops.
                      WRT-01 §6.4: "Bạn viết 231 từ" is a fact, "bài quá ngắn"
                      is a verdict — and the button is never disabled over it,
                      because a learner who wants to hand in a short essay is
                      allowed to, and the real exam does not stop them. */}
                  {words < prompt.prompt.minWords
                    ? `Bạn đang có ${words} từ. Đề yêu cầu tối thiểu ${prompt.prompt.minWords} từ.`
                    : `Bạn đang có ${words} từ.`}
                </p>
                <button
                  type="button"
                  onClick={submitEssay}
                  disabled={submitting || text.trim().length === 0}
                  className="rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {submitting ? "Đang nộp…" : "Nộp bài"}
                </button>
              </div>

              {submitError ? (
                <p role="alert" className="mt-3 text-sm leading-relaxed text-rose-700">
                  {submitError}
                </p>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function TopBar({
  prompt,
  timerText,
  timerTone,
  remainingWarning,
  words,
  minWords,
  saveState,
}: {
  prompt: WritingPrompt;
  timerText: string;
  timerTone: "timed" | "untimed" | "overrun" | "warning";
  remainingWarning: string | null;
  words: number;
  minWords: number;
  saveState: SaveState;
}) {
  const timerClass =
    timerTone === "overrun"
      ? "text-rose-700"
      : timerTone === "warning"
        ? "text-amber-700"
        : timerTone === "timed"
          ? "text-slate-900"
          : "text-slate-500";

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 text-sm">
          <BrandHomeLink className="font-bold text-slate-900 hover:text-cyan-800" />
          <Link
            href="/writing"
            className="font-medium text-slate-600 hover:text-cyan-800"
          >
            ← Danh sách đề
          </Link>
        </div>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
          {prompt.title}
        </h1>
        <dl className="flex items-center gap-6 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="text-xs text-slate-500">
              {timerTone === "untimed" ? "Đã viết" : "Còn lại"}
            </dt>
            <dd className={`font-mono text-lg font-semibold tabular-nums ${timerClass}`}>
              {timerText}
            </dd>
            {remainingWarning ? (
              <span className="text-xs font-medium text-amber-700" aria-live="polite">
                {remainingWarning}
              </span>
            ) : null}
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-xs text-slate-500">Số từ</dt>
            <dd className="font-mono text-lg font-semibold tabular-nums text-slate-900">
              {words}
              <span className="ml-1 text-xs font-normal text-slate-500">
                / tối thiểu {minWords}
              </span>
            </dd>
          </div>
          <div className="hidden text-xs text-slate-500 sm:block" aria-live="polite">
            {saveState === "saving" ? "Đang lưu…" : saveState === "saved" ? "Đã lưu" : ""}
          </div>
        </dl>
      </div>
    </header>
  );
}

function StartPanel({
  prompt,
  onStart,
}: {
  prompt: WritingPrompt;
  onStart: (mode: WritingDraftMode) => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">Bạn muốn làm thế nào?</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        Trong phòng thi bạn có {prompt.prompt.recommendedMinutes} phút cho đề này.
        Chọn có tính giờ để luyện đúng áp lực thật; hết giờ bài không bị khoá, chỉ
        hiện thời gian vượt để bạn biết.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => onStart("TIMED")}
          className="rounded-xl bg-cyan-700 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-cyan-800"
        >
          Có tính giờ · {prompt.prompt.recommendedMinutes} phút
        </button>
        <button
          type="button"
          onClick={() => onStart("UNTIMED")}
          className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-800 transition hover:border-cyan-600 hover:text-cyan-800"
        >
          Không tính giờ
        </button>
      </div>
    </div>
  );
}
