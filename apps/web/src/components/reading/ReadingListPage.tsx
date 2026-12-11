"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ProductShell } from "../layout/ProductShell";
import { ReadingFilterBar } from "./ReadingFilterBar";
import { ReadingTestCard } from "./ReadingTestCard";
import { getReadingListingCards } from "./readingListingMetadata";
import { ReadingDraftPanel } from "./ReadingDraftPanel";
import { useHiddenReadingSlugs } from "../../lib/content/useHiddenReadingSlugs";
import { formatReadingQuestionType } from "../../lib/reading/lessonSetupUtils";
import {
  getLearnerLessonState,
  type LearnerLessonState,
} from "../../lib/reading/learnerLessonState";
import {
  buildReadingDiscoveryQueryString,
  filterReadingDiscoveryCards,
  getAvailableQuestionTypes,
  getAvailableTopics,
  resolveReadingDiscoveryQuery,
  sortReadingDiscoveryCards,
  type ReadingDiscoveryQuery,
} from "../../lib/reading/readingDiscovery";

export function ReadingListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // ADM-02: lessons an admin has hidden are left out of the list.
  const hiddenSlugs = useHiddenReadingSlugs();
  const allCards = useMemo(() => getReadingListingCards().filter((card) => !hiddenSlugs.has(card.id)), [hiddenSlugs]);

  const availableQuestionTypes = useMemo(
    () => getAvailableQuestionTypes(allCards),
    [allCards],
  );

  const availableTopics = useMemo(() => getAvailableTopics(allCards), [allCards]);

  const query = useMemo(
    () =>
      resolveReadingDiscoveryQuery({
        searchParams,
        availableQuestionTypes,
        availableTopics,
      }),
    [searchParams, availableQuestionTypes, availableTopics],
  );

  // Learner state is a client-only read over localStorage — resolved
  // after mount, the same deferred pattern used elsewhere in Reading, so
  // it never runs during server rendering and never fights hydration.
  const [learnerStatesById, setLearnerStatesById] = useState<
    Record<string, LearnerLessonState | undefined>
  >({});

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const next: Record<string, LearnerLessonState | undefined> = {};

      for (const card of allCards) {
        if (card.availability !== "available") continue;

        next[card.id] = getLearnerLessonState(card.id);
      }

      setLearnerStatesById(next);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [allCards]);

  function updateQuery(partial: Partial<ReadingDiscoveryQuery>) {
    const nextQuery: ReadingDiscoveryQuery = { ...query, ...partial };
    const queryString = buildReadingDiscoveryQueryString(nextQuery);

    router.replace(`/reading${queryString}`, { scroll: false });
  }

  function handleSearchChange(value: string) {
    updateQuery({ q: value });
  }

  function handleReset() {
    router.replace("/reading", { scroll: false });
  }

  const filteredCards = useMemo(
    () => filterReadingDiscoveryCards(allCards, query, learnerStatesById),
    [allCards, query, learnerStatesById],
  );

  const sortedCards = useMemo(
    () => sortReadingDiscoveryCards(filteredCards, query.sort, learnerStatesById),
    [filteredCards, query.sort, learnerStatesById],
  );

  const questionTypeOptions = useMemo(
    () =>
      availableQuestionTypes
        .map((type) => ({ value: type, label: formatReadingQuestionType(type) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [availableQuestionTypes],
  );

  const topicOptions = useMemo(
    () => [...availableTopics].sort((a, b) => a.localeCompare(b)),
    [availableTopics],
  );

  const hasActiveFilters =
    query.q !== "" ||
    query.type !== null ||
    query.topic !== null ||
    query.progress !== "all" ||
    query.sort !== "featured";

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">
            IELTS Water Reading
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-6xl">
            Chọn bài Reading của bạn.
          </h1>

          <p className="mt-4 max-w-3xl text-lg leading-8 text-slate-600">
            Làm bài như thi thật ở Exam Mode, hoặc học sâu hơn bằng Study Mode
            với explanation, evidence, vocabulary cards và paragraph summaries.
          </p>
        </div>

        <ReadingDraftPanel />

        <h2 className="mb-4 text-2xl font-black tracking-tight text-slate-950">
          Khám phá các bài Reading
        </h2>

        <ReadingFilterBar
          searchValue={query.q}
          onSearchChange={handleSearchChange}
          progress={query.progress}
          onProgressChange={(value) => updateQuery({ progress: value })}
          questionTypeOptions={questionTypeOptions}
          questionType={query.type}
          onQuestionTypeChange={(value) => updateQuery({ type: value })}
          topicOptions={topicOptions}
          topic={query.topic}
          onTopicChange={(value) => updateQuery({ topic: value })}
          sort={query.sort}
          onSortChange={(value) => updateQuery({ sort: value })}
        />

        {sortedCards.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-lg font-black text-slate-950">
              Không có bài Reading nào khớp với bộ lọc của bạn.
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Thử đổi từ khoá tìm kiếm, loại câu hỏi, chủ đề, hoặc trạng thái
              tiến độ khác.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-5 inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white hover:bg-cyan-700"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <>
            {hasActiveFilters && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-black text-cyan-700 hover:underline"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            )}

            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {sortedCards.map((card) => (
                <ReadingTestCard
                  key={card.id}
                  {...card}
                  learnerState={learnerStatesById[card.id]?.learnerState}
                  practiceType={query.type}
                />
              ))}
            </div>
          </>
        )}
      </section>
      </div>
    </ProductShell>
  );
}
