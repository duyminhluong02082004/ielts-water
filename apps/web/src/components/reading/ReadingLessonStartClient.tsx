"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ReadingLesson } from "../../types/reading.types";
import type { ReadingLessonSetupSummary } from "../../lib/reading/lessonSetupUtils";
import {
  createReadingExamUrl,
  getExamModeParamFromAttemptMode,
  getPracticeMinutesFromDraftTimer,
  getScopeParamFromScopeConfig,
} from "../../lib/reading-exam/readingExamUrl";
import {
  READING_DRAFTS_CHANGED_EVENT,
  clearReadingAttemptDraftFromDraft,
  listReadingAttemptDrafts,
  type ReadingAttemptDraft,
} from "../../storage/reading-exam/attemptDraftStorage";
type ReadingStartMode = "study" | "practice" | "timed";

function getDraftContinueHref(draft: ReadingAttemptDraft) {
  return createReadingExamUrl({
    lessonId: draft.lessonId,
    mode: getExamModeParamFromAttemptMode(draft.attemptMode),
    scope: getScopeParamFromScopeConfig(draft.scopeConfig),
    minutes: getPracticeMinutesFromDraftTimer(draft.timerConfig),
  });
}

function formatDraftSavedAt(savedAt: string) {
  const savedDate = new Date(savedAt);

  if (Number.isNaN(savedDate.getTime())) return "Unknown time";

  return savedDate.toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function countDraftAnsweredQuestions(draft: ReadingAttemptDraft) {
  return Object.values(draft.answers ?? {}).filter(
    (answer) => typeof answer === "string" && answer.trim(),
  ).length;
}

type ReadingLessonStartClientProps = {
  testId: string;
  lesson: ReadingLesson;
  setupSummary: ReadingLessonSetupSummary;
};

const PRACTICE_MIN_MINUTES = 10;
const PRACTICE_MAX_MINUTES = 180;
const OFFICIAL_READING_TEST_MINUTES = 60;

function clampMinutes(minutes: number) {
  if (!Number.isFinite(minutes)) return 30;

  return Math.min(
    PRACTICE_MAX_MINUTES,
    Math.max(PRACTICE_MIN_MINUTES, Math.round(minutes)),
  );
}

function isLikelyFullReadingTest(passageCount: number, questionCount: number) {
  return passageCount === 3 && questionCount >= 36 && questionCount <= 42;
}

export function ReadingLessonStartClient({
  testId,
  lesson,
  setupSummary,
}: ReadingLessonStartClientProps) {
  const {
    passageCount,
    questionCount,
    suggestedMinutes,
    practiceTimeOptions,
    passageSections,
    scopeOptions,
  } = setupSummary;

  const canUseTimedTest = isLikelyFullReadingTest(passageCount, questionCount);

  const allGroupScopeIds = useMemo(() => {
    return passageSections.flatMap((passageSection) =>
      passageSection.sections.map((section) => `scope-group-${section.id}`),
    );
  }, [passageSections]);

  const [selectedScopeIds, setSelectedScopeIds] =
    useState<string[]>(allGroupScopeIds);
  const [selectedMode, setSelectedMode] =
    useState<ReadingStartMode>("practice");
  const [selectedMinutes, setSelectedMinutes] = useState(
    clampMinutes(suggestedMinutes),
  );
  const [customMinutes, setCustomMinutes] = useState("");
  const [notice, setNotice] = useState("");
  const [practiceDraft, setPracticeDraft] = useState<ReadingAttemptDraft | null>(
    null,
  );

  useEffect(() => {
    function refreshPracticeDraft() {
      const matchingDraft = listReadingAttemptDrafts().find(
        (draft) => draft.lessonId === testId && draft.attemptMode === "PRACTICE",
      );

      setPracticeDraft(matchingDraft ?? null);
    }

    const timeoutId = window.setTimeout(refreshPracticeDraft, 0);

    window.addEventListener(READING_DRAFTS_CHANGED_EVENT, refreshPracticeDraft);
    window.addEventListener("storage", refreshPracticeDraft);
    window.addEventListener("focus", refreshPracticeDraft);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener(
        READING_DRAFTS_CHANGED_EVENT,
        refreshPracticeDraft,
      );
      window.removeEventListener("storage", refreshPracticeDraft);
      window.removeEventListener("focus", refreshPracticeDraft);
    };
  }, [testId]);

  function handleDiscardPracticeDraft() {
    if (!practiceDraft) return;

    const confirmed = window.confirm(
      "Discard this unfinished Practice attempt? Its answers and progress will be lost.",
    );

    if (!confirmed) return;

    clearReadingAttemptDraftFromDraft(practiceDraft);
    setPracticeDraft(null);
  }

  const passageLabel =
    passageCount === 1 ? "1 passage" : `${passageCount} passages`;

  const questionLabel =
    questionCount === 1 ? "1 question" : `${questionCount} questions`;

const selectedScopeOptions = useMemo(() => {
  return selectedScopeIds
    .map((scopeId) =>
      scopeOptions.find((scopeOption) => scopeOption.id === scopeId),
    )
    .filter(
      (scopeOption): scopeOption is NonNullable<typeof scopeOption> =>
        Boolean(scopeOption),
    );
}, [scopeOptions, selectedScopeIds]);

  const selectedQuestionCount = useMemo(() => {
    const uniqueQuestionIds = new Set<number>();

    for (const scopeOption of selectedScopeOptions) {
      for (const questionId of scopeOption?.questionIds ?? []) {
        uniqueQuestionIds.add(questionId);
      }
    }

    return uniqueQuestionIds.size;
  }, [selectedScopeOptions]);

    const hasSelection = selectedScopeIds.length > 0;
  const allQuestionsSelected =
    allGroupScopeIds.length > 0 &&
    allGroupScopeIds.every((scopeId) => selectedScopeIds.includes(scopeId));

  const selectedPassageNumbers = passageSections
    .filter((passageSection) =>
      passageSection.sections.every((section) =>
        selectedScopeIds.includes(`scope-group-${section.id}`),
      ),
    )
    .map((passageSection) => passageSection.passageNumber);

  const isPartialScopeSelected = hasSelection && !allQuestionsSelected;

  const effectiveSelectedQuestionCount = hasSelection
    ? selectedQuestionCount
    : questionCount;

  const selectedScopeLabel = !hasSelection
    ? "Full lesson by default"
    : allQuestionsSelected
      ? "Full lesson"
      : selectedPassageNumbers.length === 1 &&
          selectedScopeIds.length ===
            passageSections.find(
              (passageSection) =>
                passageSection.passageNumber === selectedPassageNumbers[0],
            )?.sections.length
        ? `Passage ${selectedPassageNumbers[0]}`
        : `${selectedScopeIds.length} selected range${
            selectedScopeIds.length > 1 ? "s" : ""
          }`;

  function clearNoticeSoon(message: string) {
    setNotice(message);

    window.setTimeout(() => {
      setNotice("");
    }, 3600);
  }

  function handleSelectFullLesson() {
    setSelectedScopeIds(allGroupScopeIds);
    setNotice("");
  }

  function handleClearSelection() {
    setSelectedScopeIds([]);
    setNotice("");
  }

  function handleSelectPassage(passageNumber: number) {
    const passageSection = passageSections.find(
      (currentPassageSection) =>
        currentPassageSection.passageNumber === passageNumber,
    );

    if (!passageSection) return;

    const passageGroupScopeIds = passageSection.sections.map(
      (section) => `scope-group-${section.id}`,
    );

    const isWholePassageSelected = passageGroupScopeIds.every((scopeId) =>
      selectedScopeIds.includes(scopeId),
    );

    setSelectedScopeIds((currentScopeIds) => {
      if (isWholePassageSelected) {
        return currentScopeIds.filter(
          (scopeId) => !passageGroupScopeIds.includes(scopeId),
        );
      }

      return [...new Set([...currentScopeIds, ...passageGroupScopeIds])];
    });

    setNotice("");
  }

  function handleToggleGroup(scopeId: string) {
    setSelectedScopeIds((currentScopeIds) => {
      if (currentScopeIds.includes(scopeId)) {
        return currentScopeIds.filter(
          (currentScopeId) => currentScopeId !== scopeId,
        );
      }

      return [...currentScopeIds, scopeId];
    });

    setNotice("");
  }

  function handleSelectMode(mode: ReadingStartMode) {
    if (mode === "timed" && !canUseTimedTest) {
      setSelectedMode("practice");
      clearNoticeSoon(
        "Timed Test only appears for a full IELTS-style Reading test: 3 passages, around 40 questions, 60 minutes.",
      );
      return;
    }

    if (mode === "timed" && isPartialScopeSelected) {
      setSelectedMode("practice");
      clearNoticeSoon(
        "Timed Test is reserved for the full test. For selected passages or question ranges, Practice is the better mode.",
      );
      return;
    }

    setSelectedMode(mode);
    setNotice("");
  }

  function handleCustomMinutesChange(value: string) {
    setCustomMinutes(value);

    const parsedMinutes = Number(value);

    if (Number.isFinite(parsedMinutes)) {
      setSelectedMinutes(clampMinutes(parsedMinutes));
    }
  }

function getMixedScopePayloadValue(hrefValue: string) {
  if (hrefValue.startsWith("group:")) {
    return hrefValue.slice("group:".length);
  }

  return hrefValue;
}

function getScopeValue(): string {
  if (allQuestionsSelected) return "full";

  if (selectedPassageNumbers.length === 1) {
    const targetPassage = passageSections.find(
      (passageSection) =>
        passageSection.passageNumber === selectedPassageNumbers[0],
    );

    if (
      targetPassage &&
      targetPassage.sections.length === selectedScopeIds.length
    ) {
      return `passage:${selectedPassageNumbers[0]}`;
    }
  }

  const selectedHrefValues = selectedScopeOptions
    .map((scopeOption) => scopeOption.hrefValue)
    .filter((hrefValue): hrefValue is string => typeof hrefValue === "string");

  if (selectedHrefValues.length === 1) {
    return selectedHrefValues[0];
  }

  if (selectedHrefValues.length > 1) {
    return `mixed:${selectedHrefValues
      .map(getMixedScopePayloadValue)
      .join(",")}`;
  }

  return "full";
}

    function createReadingStudyUrl() {
    const params = new URLSearchParams();
    const scopeValue = getScopeValue();

    if (scopeValue && scopeValue !== "full") {
      params.set("scope", scopeValue);
    }

    const queryString = params.toString();

    return queryString
      ? `/reading/${testId}/study?${queryString}`
      : `/reading/${testId}/study`;
  }

  function getStartHref(mode: ReadingStartMode) {
    if (mode === "study") {
      return createReadingStudyUrl();
    }

    return createReadingExamUrl({
      lessonId: testId,
      mode,
      scope: getScopeValue(),
      minutes:
        mode === "timed"
          ? OFFICIAL_READING_TEST_MINUTES
          : selectedMinutes,
    });
  }

  function isGroupSelected(scopeId: string) {
    return selectedScopeIds.includes(scopeId);
  }

  function isPassageFullySelected(passageNumber: number) {
    const passageSection = passageSections.find(
      (currentPassageSection) =>
        currentPassageSection.passageNumber === passageNumber,
    );

    if (!passageSection) return false;

    return passageSection.sections.every((section) =>
      selectedScopeIds.includes(`scope-group-${section.id}`),
    );
  }

  function isPassagePartiallySelected(passageNumber: number) {
    const passageSection = passageSections.find(
      (currentPassageSection) =>
        currentPassageSection.passageNumber === passageNumber,
    );

    if (!passageSection) return false;

    const selectedCount = passageSection.sections.filter((section) =>
      selectedScopeIds.includes(`scope-group-${section.id}`),
    ).length;

    return selectedCount > 0 && selectedCount < passageSection.sections.length;
  }

  return (
    <section className="mx-auto grid max-w-[1680px] gap-5 px-5 py-6 xl:grid-cols-[320px_1fr_450px]">
      <aside className="xl:sticky xl:top-6 xl:self-start">
        <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
          <Link
            href="/reading"
            className="mb-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-700 transition hover:bg-slate-200"
          >
            ← Quay lại danh sách bài đọc
          </Link>

          <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
            Reading
          </p>

          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">
            {lesson.title}
          </h1>

          <p className="mt-2 text-sm font-bold leading-6 text-slate-600">
            {lesson.subtitle}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {lesson.topic ? (
              <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-black text-cyan-700 ring-1 ring-cyan-100">
                {lesson.topic}
              </span>
            ) : null}

            {lesson.difficulty ? (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-black text-indigo-700 ring-1 ring-indigo-100">
                {lesson.difficulty}
              </span>
            ) : null}

            {lesson.source ? (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">
                {lesson.source}
              </span>
            ) : null}
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-400">
                Passages
              </span>
              <span className="text-sm font-black text-cyan-700">
                {passageCount}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-400">
                Questions
              </span>
              <span className="text-sm font-black text-indigo-700">
                {questionCount}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
              <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-400">
                Suggested
              </span>
              <span className="text-sm font-black text-amber-700">
                {suggestedMinutes} min
              </span>
            </div>
          </div>

          <p className="mt-4 text-xs font-semibold leading-5 text-slate-500">
            Select the full lesson, a passage, or specific question ranges. The
            start panel updates automatically.
          </p>
        </section>
      </aside>

            <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
        {selectedMode === "study" ? (
          <div className="flex min-h-[520px] flex-col justify-between rounded-[1.5rem] border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-cyan-50 p-6">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-indigo-600">
                Study Mode
              </p>

              <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950">
                Start learning without choosing questions
              </h2>

              <p className="mt-3 max-w-2xl text-sm font-semibold leading-7 text-slate-600">
                Study Mode is designed for understanding the reading passage,
                building vocabulary, viewing the passage map, and studying
                difficult sentences. It does not show question forms or answer
                inputs.
              </p>

              <div className="mt-6 grid gap-3 md:grid-cols-2">
                <div className="rounded-3xl border border-white bg-white/80 p-5 shadow-sm">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-700">
                    Passage Understanding
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">
                    Read the passage with support from paragraph flow, main
                    ideas, and sentence-level explanations.
                  </p>
                </div>

                <div className="rounded-3xl border border-white bg-white/80 p-5 shadow-sm">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-indigo-700">
                    Vocabulary Engine
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">
                    Build a lesson-linked vocabulary pack that can later be
                    reviewed on mobile.
                  </p>
                </div>

                <div className="rounded-3xl border border-white bg-white/80 p-5 shadow-sm">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-emerald-700">
                    Automation Ready
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">
                    Study data can later connect to attempts, wrong answers,
                    evidence sentences, and personalized review queues.
                  </p>
                </div>

                <div className="rounded-3xl border border-white bg-white/80 p-5 shadow-sm">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-amber-700">
                    No Spoilers by Default
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">
                    Study Mode can support safe pre-attempt learning without
                    exposing answer explanations.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 rounded-3xl border border-indigo-100 bg-white/90 p-5">
              <p className="text-sm font-black text-slate-950">
                Current study scope
              </p>

              <p className="mt-1 text-sm font-semibold leading-6 text-slate-600">
                {selectedScopeLabel}. You do not need to select question types
                before starting Study Mode.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                  PHẠM VI HỌC
                </p>

                <h2 className="mt-2 text-2xl font-black text-slate-950">
                  Bạn muốn luyện tập phần nào?
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSelectFullLesson}
                  className={`rounded-2xl px-4 py-3 text-sm font-black transition ${
                    allQuestionsSelected
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                  }`}
                >
                  {allQuestionsSelected
                    ? "Đã chọn toàn bộ bài ✓"
                    : "Chọn toàn bộ bài"}
                  <span className="ml-1 opacity-80">· {questionCount} câu</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-black text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200"
                >
                  Đặt lại phạm vi
                </button>
              </div>
            </div>

            {!hasSelection ? (
              <div className="mt-5 rounded-3xl border border-dashed border-cyan-300 bg-cyan-50 p-5">
                <p className="text-sm font-black text-cyan-950">
                  No custom range selected.
                </p>
                <p className="mt-1 text-xs font-semibold leading-5 text-cyan-900/80">
                  The full lesson will start by default. Select a passage or
                  question group only if you want focused practice.
                </p>
              </div>
            ) : null}

            <div className="mt-5 grid gap-4">
              {passageSections.map((passageSection) => {
                const passageFullySelected = isPassageFullySelected(
                  passageSection.passageNumber,
                );
                const passagePartiallySelected = isPassagePartiallySelected(
                  passageSection.passageNumber,
                );

                return (
                  <section
                    key={passageSection.passageNumber}
                    className={`overflow-hidden rounded-3xl border transition ${
                      passageFullySelected
                        ? "border-emerald-300 bg-emerald-50"
                        : passagePartiallySelected
                          ? "border-amber-300 bg-amber-50"
                          : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectPassage(passageSection.passageNumber)
                        }
                        className="flex items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-lg border text-xs font-black ${
                            passageFullySelected
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : passagePartiallySelected
                                ? "border-amber-500 bg-amber-500 text-white"
                                : "border-slate-300 bg-white text-slate-400"
                          }`}
                        >
                          {passageFullySelected
                            ? "✓"
                            : passagePartiallySelected
                              ? "–"
                              : ""}
                        </span>

                        <div>
                          <p className="text-base font-black text-slate-950">
                            Passage {passageSection.passageNumber}
                          </p>

                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            {passageSection.questionCount} questions ·{" "}
                            {passageSection.sections.length} question group
                            {passageSection.sections.length === 1 ? "" : "s"}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleSelectPassage(passageSection.passageNumber)
                        }
                        className={`w-fit rounded-2xl px-4 py-2 text-xs font-black transition ${
                          passageFullySelected
                            ? "bg-white text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-slate-950 text-white hover:bg-slate-800"
                        }`}
                      >
                        {passageFullySelected
                          ? "Passage selected"
                          : "Select passage"}
                      </button>
                    </div>

                    <div className="grid gap-2 px-4 pb-4 md:grid-cols-2 2xl:grid-cols-3">
                      {passageSection.sections.map((section) => {
                        const scopeId = `scope-group-${section.id}`;
                        const selected = isGroupSelected(scopeId);

                        return (
                          <button
                            key={section.id}
                            type="button"
                            onClick={() => handleToggleGroup(scopeId)}
                            className={`rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm ${
                              selected
                                ? "border-emerald-300 bg-white shadow-sm"
                                : "border-slate-200 bg-white/70 hover:bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-black ${
                                  selected
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {section.rangeLabel}
                              </span>

                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[0.65rem] font-black ${
                                  selected
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-slate-300 bg-white text-transparent"
                                }`}
                              >
                                ✓
                              </span>
                            </div>

                            <p className="mt-3 text-sm font-black text-slate-950">
                              {section.typeLabel}
                            </p>

                            <p className="mt-1 line-clamp-1 text-xs font-semibold text-slate-500">
                              {section.questionCount}Q · {section.title}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </section>

      <aside className="xl:sticky xl:top-6 xl:self-start">
        <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-xl">
          <div className="bg-slate-950 p-5 text-white">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-300">
              BẢNG BẮT ĐẦU
            </p>

            <h2 className="mt-2 text-2xl font-black">Sẵn sàng làm bài</h2>

            <p className="mt-2 text-xs font-semibold leading-5 text-slate-300">
              Chọn phạm vi, chế độ và thời gian. Khuyên dùng Chế độ Luyện tập cho các phạm vi đã chọn.
            </p>
          </div>

          <div className="space-y-4 p-4">
            {practiceDraft ? (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-700">
                  Bài Luyện tập chưa hoàn thành
                </p>

                <p className="mt-2 text-sm font-black text-slate-950">
                  {practiceDraft.scopeConfig?.scopeLabel ?? "Toàn bộ bài học"}
                </p>

                <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">
                  Đã làm {countDraftAnsweredQuestions(practiceDraft)} câu ·
                  đã lưu lúc {formatDraftSavedAt(practiceDraft.savedAt)}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href={getDraftContinueHref(practiceDraft)}
                    className="rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-black text-white hover:bg-emerald-700"
                  >
                    Tiếp tục bài Luyện tập →
                  </Link>

                  <button
                    type="button"
                    onClick={handleDiscardPracticeDraft}
                    className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs font-black text-slate-600 hover:bg-slate-50"
                  >
                    Xóa bản nháp
                  </button>
                </div>

                <p className="mt-3 text-xs font-semibold leading-5 text-emerald-900/70">
                  Bạn vẫn có thể bắt đầu bài Luyện tập mới ở bên dưới.
                </p>
              </div>
            ) : null}

            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
                Phạm vi đã chọn
              </p>

              <p className="mt-2 text-base font-black text-slate-950">
                {selectedScopeLabel}
              </p>

              <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">
                {effectiveSelectedQuestionCount} câu hỏi{" "}
                {hasSelection ? "đã chọn" : "mặc định (toàn bộ)"}
              </p>
            </div>

            {notice ? (
              <div className="rounded-2xl bg-amber-50 p-4 text-xs font-bold leading-5 text-amber-800 ring-1 ring-amber-200">
                {notice}
              </div>
            ) : null}

            <div>
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
                Chế độ học
              </p>

              <div
                className={`mt-2 grid gap-2 ${
                  canUseTimedTest ? "grid-cols-3" : "grid-cols-2"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectMode("study")}
                  className={`rounded-2xl px-3 py-3 text-xs font-black transition ${
                    selectedMode === "study"
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                  }`}
                >
                  Đọc sâu
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMode("practice")}
                  className={`rounded-2xl px-3 py-3 text-xs font-black transition ${
                    selectedMode === "practice"
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  }`}
                >
                  Luyện tập
                </button>

                {canUseTimedTest ? (
                  <button
                    type="button"
                    onClick={() => handleSelectMode("timed")}
                    className={`rounded-2xl px-3 py-3 text-xs font-black transition ${
                      selectedMode === "timed"
                        ? "bg-cyan-600 text-white"
                        : isPartialScopeSelected
                          ? "bg-slate-100 text-slate-400 ring-1 ring-slate-200"
                          : "bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200"
                    }`}
                  >
                    Thi tính giờ
                  </button>
                ) : null}
              </div>

              {!canUseTimedTest ? (
                <p className="mt-2 text-xs font-semibold leading-5 text-slate-500">
                  Chế độ Thi tính giờ chỉ dành cho đề thi IELTS đầy đủ (3 bài đọc, ~40 câu hỏi, 60 phút).
                </p>
              ) : null}
            </div>

            {selectedMode === "timed" ? (
              <div className="rounded-2xl bg-cyan-50 p-4 ring-1 ring-cyan-200">
                <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">
                  Official timing
                </p>

                <p className="mt-2 text-base font-black text-cyan-950">
                  60 minutes
                </p>

                <p className="mt-1 text-xs font-semibold leading-5 text-cyan-950/70">
                  Timed Test follows full IELTS Reading conditions: 3 passages,
                  around 40 questions, 60 minutes.
                </p>
              </div>
            ) : null}

            {selectedMode === "practice" ? (
              <div>
                <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
                  Practice time
                </p>

                <div className="mt-2 grid grid-cols-3 gap-2">
                  {practiceTimeOptions.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => setSelectedMinutes(minutes)}
                      className={`rounded-2xl px-3 py-3 text-xs font-black transition ${
                        selectedMinutes === minutes
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50"
                      }`}
                    >
                      {minutes}
                      <span className="block text-[0.6rem] uppercase tracking-[0.1em]">
                        min
                      </span>
                    </button>
                  ))}

                  <label className="col-span-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-emerald-800">
                        TỰ CHỌN THỜI GIAN
                    </span>

                    <div className="mt-2 flex items-center gap-2">
                        <input
                        type="number"
                        min={PRACTICE_MIN_MINUTES}
                        max={PRACTICE_MAX_MINUTES}
                        value={customMinutes}
                        onChange={(event) =>
                            handleCustomMinutesChange(event.target.value)
                        }
                        placeholder="Nhập số phút"
                        className="min-w-0 flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-sm font-black text-slate-950 outline-none placeholder:text-slate-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                        />

                        <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
                        10–180 phút
                        </span>
                    </div>
                  </label>
                </div>
              </div>
            ) : null}

            <Link
              href={getStartHref(selectedMode)}
              className={`flex items-center justify-center rounded-2xl px-5 py-4 text-sm font-black text-white shadow-sm transition ${
                selectedMode === "study"
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : selectedMode === "practice"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-cyan-600 hover:bg-cyan-700"
              }`}
            >
              Bắt đầu{" "}
              {selectedMode === "study"
                ? "Đọc sâu"
                : selectedMode === "practice"
                  ? "Luyện tập"
                  : "Thi tính giờ"}{" "}
              →
            </Link>

            <p className="text-xs font-semibold leading-5 text-slate-500">
              Chế độ Luyện tập hỗ trợ tùy chỉnh thời gian và phạm vi câu hỏi. Chế độ Thi tính giờ dành riêng cho bài thi IELTS đầy đủ.
            </p>
          </div>
        </section>
      </aside>
    </section>
  );
}