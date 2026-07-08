"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import type { ReadingLesson } from "../../types/reading.types";
import type {
  LexiconEntry,
  PassageMapItemV2,
  SentenceBreakdownV2,
} from "../../types/readingStudy.types";

import { resolveReadingScopeFromSearchParams } from "../../lib/reading-exam/readingScopeConfig";
import { resolveReadingStudyScope } from "../../lib/reading-study/readingStudyResolver";

import { ReadingLessonReadinessPanel } from "./ReadingLessonReadinessPanel";
import { StudyModeGuideSteps } from "./StudyModeGuideSteps";

import styles from "../../styles/readingStudy.module.css";


type ReadingStudyPageProps = {
  lesson: ReadingLesson;
  searchParams?: Record<string, string | string[] | undefined>;
};

type StudyToolTab = "map" | "breakdown" | "vocab";

function getSearchParamValue(
  searchParams: ReadingStudyPageProps["searchParams"],
  key: string,
) {
  const value = searchParams?.[key];

  if (Array.isArray(value)) return value[0];

  return value;
}

function createUrlSearchParams(
  searchParams: ReadingStudyPageProps["searchParams"],
) {
  const params = new URLSearchParams();

  Object.entries(searchParams ?? {}).forEach(([key, value]) => {
    if (typeof value === "string") {
      params.set(key, value);
      return;
    }

    if (Array.isArray(value) && value[0]) {
      params.set(key, value[0]);
    }
  });

  return params;
}

function uniqueNumbers(values: number[]) {
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

function getParagraphPassageNumber(paragraph: { passageNumber?: number }) {
  return paragraph.passageNumber ?? 1;
}

function createParagraphLabelLookup(paragraphs: { id: string }[]) {
  return paragraphs.reduce<Record<string, string>>((lookup, paragraph, index) => {
    lookup[paragraph.id] = `Paragraph ${index + 1}`;

    return lookup;
  }, {});
}

function getParagraphDisplayLabel({
  paragraphId,
  labelLookup,
}: {
  paragraphId: string;
  labelLookup?: Record<string, string>;
}) {
  return labelLookup?.[paragraphId] ?? "Paragraph";
}

function getParagraphAnchorId(paragraphId: string) {
  return `study-${paragraphId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;
}

function focusStudyParagraph(paragraphId: string) {
  if (typeof document === "undefined") return;

  const targetElement = document.getElementById(
    getParagraphAnchorId(paragraphId),
  );

  if (!targetElement) return;

  targetElement.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  targetElement.classList.remove("studyParagraphFocus");

  // Restart animation when clicking the same paragraph repeatedly.
  void targetElement.offsetWidth;

  targetElement.classList.add("studyParagraphFocus");

  window.setTimeout(() => {
    targetElement.classList.remove("studyParagraphFocus");
  }, 2400);
}

function getPracticeHref({
  lessonId,
  scope,
}: {
  lessonId: string;
  scope?: string;
}) {
  const params = new URLSearchParams();

  params.set("mode", "practice");

  if (scope && scope !== "full") {
    params.set("scope", scope);
  }

  return `/reading/${lessonId}/exam?${params.toString()}`;
}

function getTimedHref({
  lessonId,
  scope,
}: {
  lessonId: string;
  scope?: string;
}) {
  const params = new URLSearchParams();

  params.set("mode", "timed");

  if (scope && scope !== "full") {
    params.set("scope", scope);
  }

  return `/reading/${lessonId}/exam?${params.toString()}`;
}

function EmptyStudyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div
      style={{
        border: "1px dashed #cbd5e1",
        borderRadius: 18,
        background: "#f8fafc",
        padding: 16,
      }}
    >
      <h3
        style={{
          margin: 0,
          color: "#0f172a",
          fontSize: 15,
        }}
      >
        {title}
      </h3>

      <p
        style={{
          margin: "7px 0 0",
          color: "#64748b",
          fontSize: 13,
          lineHeight: 1.6,
        }}
      >
        {description}
      </p>
    </div>
  );
}

function StudyStatusChip({
  label,
  isReady,
}: {
  label: string;
  isReady: boolean;
}) {
  return (
    <span
      style={{
        border: isReady ? "1px solid #bbf7d0" : "1px solid #fed7aa",
        background: isReady ? "#f0fdf4" : "#fff7ed",
        color: isReady ? "#166534" : "#c2410c",
        borderRadius: 999,
        padding: "5px 9px",
        fontSize: 11,
        fontWeight: 900,
        whiteSpace: "nowrap",
      }}
    >
      {isReady ? "✅" : "⚠️"} {label}
    </span>
  );
}

function renderMapItems({
  items,
  getParagraphLabel,
  onFocusParagraph,
}: {
  items: PassageMapItemV2[];
  getParagraphLabel: (paragraphId: string) => string;
  onFocusParagraph: (paragraphId: string) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyStudyState
        title="Passage map is not ready yet"
        description="When the lesson package includes passage-map data, this area will automatically show paragraph gist, writer move, and reading direction."
      />
    );
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {items.map((item) => (
        <article
          key={item.id}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: 16,
            background: "#ffffff",
            padding: 14,
          }}
        >
          <p
            style={{
              margin: "0 0 5px",
              color: "#4f46e5",
              fontSize: 11,
              fontWeight: 950,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            {getParagraphLabel(item.paragraphId)}
          </p>

          <h3
            style={{
              margin: 0,
              color: "#0f172a",
              fontSize: 15,
            }}
          >
            {item.titleEn}
          </h3>

          <p
            style={{
              margin: "7px 0 0",
              color: "#475569",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            {item.mainIdeaEn}
          </p>

          <p
            style={{
              margin: "7px 0 0",
              color: "#64748b",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            {item.mainIdeaVi}
          </p>

          {item.writerMove || item.writerMoveVi ? (
            <div
              style={{
                marginTop: 10,
                borderRadius: 12,
                background: "#f8fafc",
                padding: 10,
              }}
            >
              <strong
                style={{
                  color: "#334155",
                  fontSize: 12,
                }}
              >
                Writer move
              </strong>

              <p
                style={{
                  margin: "4px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                {item.writerMoveVi || item.writerMove}
              </p>
            </div>
          ) : null}

          <button
                type="button"
                onClick={() => onFocusParagraph(item.paragraphId)}
                style={{
                  marginTop: 12,
                  border: "1px solid #c7d2fe",
                  borderRadius: 999,
                  background: "#eef2ff",
                  color: "#3730a3",
                  padding: "7px 10px",
                  fontSize: 11,
                  fontWeight: 950,
                  cursor: "pointer",
                }}
              >
                Jump to {getParagraphLabel(item.paragraphId)}
              </button>
        </article>
      ))}
    </div>
  );
}

function renderBreakdowns({
  items,
  getParagraphLabel,
  onFocusParagraph,
}: {
  items: SentenceBreakdownV2[];
  getParagraphLabel: (paragraphId: string) => string;
  onFocusParagraph: (paragraphId: string) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyStudyState
        title="Sentence breakdowns are not ready yet"
        description="When the lesson package includes breakdown data, difficult sentences will be split into simple English, Vietnamese meaning, chunks, and grammar skeletons automatically."
      />
    );
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {items.slice(0, 8).map((item) => (
        <article
          key={item.id}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: 16,
            background: "#ffffff",
            padding: 14,
          }}
        >
          <p
            style={{
              margin: "0 0 7px",
              color: "#4f46e5",
              fontSize: 11,
              fontWeight: 950,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            {getParagraphLabel(item.paragraphId)} · Difficult sentence
          </p>

          <p
            style={{
              margin: 0,
              color: "#0f172a",
              fontSize: 13,
              lineHeight: 1.6,
              fontWeight: 750,
            }}
          >
            {item.original}
          </p>

          <div
            style={{
              display: "grid",
              gap: 8,
              marginTop: 10,
            }}
          >
            <div
              style={{
                borderRadius: 12,
                background: "#f8fafc",
                padding: 10,
              }}
            >
              <strong style={{ color: "#334155", fontSize: 12 }}>
                Simple English
              </strong>

              <p
                style={{
                  margin: "4px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                {item.simpleEnglish}
              </p>
            </div>

            <div
              style={{
                borderRadius: 12,
                background: "#f8fafc",
                padding: 10,
              }}
            >
              <strong style={{ color: "#334155", fontSize: 12 }}>
                Vietnamese
              </strong>

              <p
                style={{
                  margin: "4px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                {item.vietnamese}
              </p>
            </div>

            {item.grammarSkeleton ? (
              <div
                style={{
                  borderRadius: 12,
                  background: "#eef2ff",
                  padding: 10,
                }}
              >
                <strong style={{ color: "#3730a3", fontSize: 12 }}>
                  Grammar skeleton
                </strong>

                <p
                  style={{
                    margin: "4px 0 0",
                    color: "#4338ca",
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  {item.grammarSkeleton}
                </p>
              </div>
            ) : null}
          </div>

          <button
                  type="button"
                  onClick={() => onFocusParagraph(item.paragraphId)}
                  style={{
                    marginTop: 12,
                    border: "1px solid #c7d2fe",
                    borderRadius: 999,
                    background: "#eef2ff",
                    color: "#3730a3",
                    padding: "7px 10px",
                    fontSize: 11,
                    fontWeight: 950,
                    cursor: "pointer",
                  }}
                >
                  Jump to {getParagraphLabel(item.paragraphId)}
                </button>
        </article>
      ))}

      {items.length > 8 ? (
        <p
          style={{
            margin: 0,
            color: "#64748b",
            fontSize: 12,
            lineHeight: 1.5,
            fontWeight: 750,
          }}
        >
          Showing the first 8 breakdowns. More detailed filtering can be added
          later.
        </p>
      ) : null}
    </div>
  );
}

function renderVocab({
  entries,
  activePassageNumber,
  getParagraphLabel,
  onFocusParagraph,
}: {
  entries: LexiconEntry[];
  activePassageNumber: number;
  getParagraphLabel: (paragraphId: string) => string;
  onFocusParagraph: (paragraphId: string) => void;
}) {
  if (entries.length === 0) {
    return (
      <EmptyStudyState
        title="Vocabulary pack is not ready yet"
        description="When lexicon data is available, Study Mode will automatically show essential words, collocations, context meanings, and save-to-pack options."
      />
    );
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {entries.slice(0, 14).map((entry) => {
        const preferredOccurrence =
          entry.occurrences.find(
            (occurrence) => occurrence.passageNumber === activePassageNumber,
          ) ?? entry.occurrences[0];

        return (
        <article
          key={entry.id}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: 16,
            background: "#ffffff",
            padding: 14,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              alignItems: "flex-start",
            }}
          >
            <div>
              <h3
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: 16,
                }}
              >
                {entry.text}
              </h3>

              <p
                style={{
                  margin: "4px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                }}
              >
                {entry.type} · {entry.level ?? "level pending"} ·{" "}
                {entry.learningPriority}
              </p>
            </div>

            {entry.isAnswerCritical ? (
              <span
                style={{
                  borderRadius: 999,
                  background: "#fff7ed",
                  color: "#c2410c",
                  border: "1px solid #fed7aa",
                  padding: "4px 8px",
                  fontSize: 11,
                  fontWeight: 900,
                  whiteSpace: "nowrap",
                }}
              >
                answer-critical
              </span>
            ) : null}
          </div>

          <p
            style={{
              margin: "9px 0 0",
              color: "#334155",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            {entry.meaningVi}
          </p>

          <p
            style={{
              margin: "6px 0 0",
              color: "#64748b",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            {entry.simpleMeaningEn}
          </p>

          {entry.collocations.length > 0 ? (
            <div
              style={{
                display: "flex",
                gap: 6,
                flexWrap: "wrap",
                marginTop: 9,
              }}
            >
              {entry.collocations.slice(0, 4).map((collocation) => (
                <span
                  key={collocation}
                  style={{
                    borderRadius: 999,
                    background: "#f1f5f9",
                    color: "#475569",
                    padding: "4px 8px",
                    fontSize: 11,
                    fontWeight: 800,
                  }}
                >
                  {collocation}
                </span>
              ))}
            </div>
          ) : null}

          {preferredOccurrence?.paragraphId ? (
            <button
              type="button"
              onClick={() => onFocusParagraph(preferredOccurrence.paragraphId)}
              style={{
                marginTop: 12,
                border: "1px solid #c7d2fe",
                borderRadius: 999,
                background: "#eef2ff",
                color: "#3730a3",
                padding: "7px 10px",
                fontSize: 11,
                fontWeight: 950,
                cursor: "pointer",
              }}
            >
              See in {getParagraphLabel(preferredOccurrence.paragraphId)}
            </button>
          ) : null}
        </article>
        );
      })}

      {entries.length > 14 ? (
        <p
          style={{
            margin: 0,
            color: "#64748b",
            fontSize: 12,
            lineHeight: 1.5,
            fontWeight: 750,
          }}
        >
          Showing the first 14 vocab items. Pack selection and review queue will
          come in the next learner pass.
        </p>
      ) : null}
    </div>
  );
}

export function ReadingStudyPage({
  lesson,
  searchParams,
}: ReadingStudyPageProps) {
  const [activeTab, setActiveTab] = useState<StudyToolTab>("map");
  const [selectedPassageNumber, setSelectedPassageNumber] = useState<
    number | null
  >(null);

  const searchParamsLike = useMemo(
    () => createUrlSearchParams(searchParams),
    [searchParams],
  );

  const scopeResolution = useMemo(
    () =>
      resolveReadingScopeFromSearchParams({
        lesson,
        searchParams: searchParamsLike,
      }),
    [lesson, searchParamsLike],
  );

  const studyScope = useMemo(
    () =>
      resolveReadingStudyScope({
        lesson,
        scopeConfig: scopeResolution.scopeConfig,
      }),
    [lesson, scopeResolution.scopeConfig],
  );

  const visibleParagraphs =
    scopeResolution.visibleParagraphs.length > 0
      ? scopeResolution.visibleParagraphs
      : lesson.paragraphs;

  const passageNumbers = uniqueNumbers(
    visibleParagraphs.map((paragraph) =>
      getParagraphPassageNumber(paragraph),
    ),
  );

  const activePassageNumber =
    selectedPassageNumber && passageNumbers.includes(selectedPassageNumber)
      ? selectedPassageNumber
      : passageNumbers[0] ?? 1;

  const activeParagraphs = visibleParagraphs.filter(
    (paragraph) => getParagraphPassageNumber(paragraph) === activePassageNumber,
  );

  const activeParagraphLabelLookup = createParagraphLabelLookup(activeParagraphs);

const getActiveParagraphLabel = (paragraphId: string) =>
  getParagraphDisplayLabel({
    paragraphId,
    labelLookup: activeParagraphLabelLookup,
  });

  const activeMapItems = studyScope.visiblePassageMaps.filter(
    (item) => item.passageNumber === activePassageNumber,
  );

  const activeBreakdowns = studyScope.visibleSentenceBreakdowns.filter(
    (item) => item.passageNumber === activePassageNumber,
  );

  const activeLexiconEntries = studyScope.visibleLexiconEntries.filter((entry) =>
    entry.occurrences.some(
      (occurrence) => occurrence.passageNumber === activePassageNumber,
    ),
  );

  const scopeValue = getSearchParamValue(searchParams, "scope");
  const isTeacherPreviewEnabled =
    getSearchParamValue(searchParams, "teacher") === "1" ||
    getSearchParamValue(searchParams, "debug") === "readiness";

  const practiceHref = getPracticeHref({
    lessonId: lesson.testId,
    scope: scopeValue,
  });

  const timedHref = getTimedHref({
    lessonId: lesson.testId,
    scope: scopeValue,
  });

  const isMapReady = activeMapItems.length > 0;
  const isBreakdownReady = activeBreakdowns.length > 0;
  const isVocabReady = activeLexiconEntries.length > 0;

  return (
    <main className={styles.pageShell}>
      <div className={styles.pageContainer}>
        <section className={styles.heroCard}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 16,
              alignItems: "flex-start",
              flexWrap: "wrap",
            }}
          >
            <div>
              <p
                style={{
                  margin: "0 0 7px",
                  color: "#4f46e5",
                  fontSize: 12,
                  fontWeight: 950,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                }}
              >
                IELTS Water · Study Mode
              </p>

              <h1
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: "clamp(28px, 4vw, 42px)",
                  lineHeight: 1.05,
                }}
              >
                {lesson.title}
              </h1>

              <p
                style={{
                  margin: "10px 0 0",
                  color: "#64748b",
                  fontSize: 14,
                  lineHeight: 1.6,
                  maxWidth: 760,
                }}
              >
                {lesson.subtitle}
              </p>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  marginTop: 14,
                }}
              >
                <span
                  style={{
                    border: "1px solid #cbd5e1",
                    background: "#f8fafc",
                    color: "#334155",
                    borderRadius: 999,
                    padding: "5px 9px",
                    fontSize: 11,
                    fontWeight: 900,
                  }}
                >
                  Scope: {scopeResolution.scopeConfig.scopeLabel}
                </span>

                <StudyStatusChip label="Map" isReady={isMapReady} />
                <StudyStatusChip
                  label="Breakdown"
                  isReady={isBreakdownReady}
                />
                <StudyStatusChip label="Vocab" isReady={isVocabReady} />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <Link
                href={practiceHref}
                style={{
                  border: "1px solid #4f46e5",
                  borderRadius: 999,
                  background: "#4f46e5",
                  color: "#ffffff",
                  padding: "10px 14px",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 950,
                }}
              >
                Ready to Practice
              </Link>

              <Link
                href={timedHref}
                style={{
                  border: "1px solid #cbd5e1",
                  borderRadius: 999,
                  background: "#ffffff",
                  color: "#334155",
                  padding: "10px 14px",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 950,
                }}
              >
                Timed Test
              </Link>
            </div>
          </div>
        </section>


        <StudyModeGuideSteps
          mapReady={isMapReady}
          breakdownReady={isBreakdownReady}
          vocabReady={isVocabReady}
          practiceHref={practiceHref}
          onOpenMap={() => setActiveTab("map")}
          onOpenBreakdown={() => setActiveTab("breakdown")}
          onOpenVocab={() => setActiveTab("vocab")}
        />


        {isTeacherPreviewEnabled ? (
          <ReadingLessonReadinessPanel lesson={lesson} />
        ) : null}

        <section className={styles.studyLayout}>
          <div className={styles.passageColumn}>
            <div
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 24,
                background: "#ffffff",
                padding: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {passageNumbers.map((passageNumber) => {
                  const isActive = passageNumber === activePassageNumber;

                  return (
                    <button
                      key={passageNumber}
                      type="button"
                      onClick={() => setSelectedPassageNumber(passageNumber)}
                      style={{
                        border: isActive
                          ? "1px solid #4f46e5"
                          : "1px solid #cbd5e1",
                        background: isActive ? "#eef2ff" : "#ffffff",
                        color: isActive ? "#3730a3" : "#334155",
                        borderRadius: 999,
                        padding: "8px 12px",
                        fontSize: 12,
                        fontWeight: 950,
                        cursor: "pointer",
                      }}
                    >
                      Passage {passageNumber}
                    </button>
                  );
                })}
              </div>
            </div>

            <article
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: 28,
                background: "#ffffff",
                padding: 22,
                boxShadow: "0 20px 50px rgba(15, 23, 42, 0.06)",
              }}
            >
              <p
                style={{
                  margin: "0 0 8px",
                  color: "#4f46e5",
                  fontSize: 12,
                  fontWeight: 950,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                Passage {activePassageNumber} · Read first
              </p>

              <h2
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: 24,
                }}
              >
                Build meaning before answering
              </h2>

              <p
                style={{
                  margin: "8px 0 18px",
                  color: "#64748b",
                  fontSize: 13,
                  lineHeight: 1.6,
                }}
              >
                Read the passage first. Use the study tools on the right only
                when you need support.
              </p>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 18,
                }}
              >
                {activeParagraphs.map((paragraph) => (
                  <button
                    key={paragraph.id}
                    type="button"
                    onClick={() => focusStudyParagraph(paragraph.id)}
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRadius: 999,
                      background: "#f8fafc",
                      color: "#334155",
                      padding: "7px 10px",
                      fontSize: 12,
                      fontWeight: 900,
                      cursor: "pointer",
                    }}
                  >
                    {getActiveParagraphLabel(paragraph.id)}
                  </button>
                ))}
              </div>

              <div style={{ display: "grid", gap: 18 }}>
                {activeParagraphs.map((paragraph) => (
                  <section
                    key={paragraph.id}
                    id={getParagraphAnchorId(paragraph.id)}
                    style={{
                      scrollMarginTop: 24,
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: 16,
                    }}
                  >
                    <p
                      style={{
                        margin: "0 0 5px",
                        color: "#64748b",
                        fontSize: 12,
                        fontWeight: 900,
                      }}
                    >
                      {getActiveParagraphLabel(paragraph.id)}
                    </p>

                    <h3
                      style={{
                        margin: 0,
                        color: "#0f172a",
                        fontSize: 18,
                      }}
                    >
                      {paragraph.titleEn}
                    </h3>

                    {paragraph.titleVi ? (
                      <p
                        style={{
                          margin: "4px 0 0",
                          color: "#64748b",
                          fontSize: 13,
                        }}
                      >
                        {paragraph.titleVi}
                      </p>
                    ) : null}

                    {paragraph.quickMapVi ? (
                      <div
                        style={{
                          marginTop: 10,
                          borderRadius: 14,
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          padding: 11,
                        }}
                      >
                        <strong
                          style={{
                            color: "#334155",
                            fontSize: 12,
                          }}
                        >
                          Quick map
                        </strong>

                        <p
                          style={{
                            margin: "4px 0 0",
                            color: "#64748b",
                            fontSize: 12,
                            lineHeight: 1.5,
                          }}
                        >
                          {paragraph.quickMapVi}
                        </p>
                      </div>
                    ) : null}

                    <p
                      style={{
                        margin: "12px 0 0",
                        color: "#1e293b",
                        fontSize: 16,
                        lineHeight: 1.85,
                      }}
                    >
                      {paragraph.text}
                    </p>
                  </section>
                ))}
              </div>
            </article>
          </div>

          <aside className={styles.studyToolsAside}>
            <div>
              <p
                style={{
                  margin: "0 0 5px",
                  color: "#4f46e5",
                  fontSize: 12,
                  fontWeight: 950,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                Study tools
              </p>

              <h2
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: 20,
                }}
              >
                Passage {activePassageNumber} support
              </h2>

              <p
                style={{
                  margin: "6px 0 0",
                  color: "#64748b",
                  fontSize: 12,
                  lineHeight: 1.5,
                }}
              >
                These tools are data-driven. When a lesson package has map,
                breakdown, and lexicon data, they appear here automatically.
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 7,
              }}
            >
              {[
                { id: "map", label: "Map" },
                { id: "breakdown", label: "Breakdown" },
                { id: "vocab", label: "Vocab" },
              ].map((tab) => {
                const isActive = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as StudyToolTab)}
                    style={{
                      border: isActive
                        ? "1px solid #4f46e5"
                        : "1px solid #e2e8f0",
                      background: isActive ? "#eef2ff" : "#ffffff",
                      color: isActive ? "#3730a3" : "#475569",
                      borderRadius: 14,
                      padding: "9px 8px",
                      fontSize: 12,
                      fontWeight: 950,
                      cursor: "pointer",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className={styles.studyToolsScrollArea}>
              {activeTab === "map"
                ? renderMapItems({
                    items: activeMapItems,
                    getParagraphLabel: getActiveParagraphLabel,
                    onFocusParagraph: focusStudyParagraph,
                  })
                : null}

              {activeTab === "breakdown"
                ? renderBreakdowns({
                    items: activeBreakdowns,
                    getParagraphLabel: getActiveParagraphLabel,
                    onFocusParagraph: focusStudyParagraph,
                  })
                : null}

              {activeTab === "vocab"
                ? renderVocab({
                    entries: activeLexiconEntries,
                    activePassageNumber,
                    getParagraphLabel: getActiveParagraphLabel,
                    onFocusParagraph: focusStudyParagraph,
                  })
                : null}
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}