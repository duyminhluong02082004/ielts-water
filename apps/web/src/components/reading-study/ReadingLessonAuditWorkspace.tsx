"use client";

import { useMemo, useState } from "react";

import type { ReadingLessonReadiness } from "../../lib/reading-study/readingLessonReadiness";
import {
  buildReadingLessonReadinessIssues,
  type ReadingLessonReadinessIssue,
  type ReadingLessonReadinessIssueSeverity,
} from "../../lib/reading-study/readingLessonReadinessIssues";
import { focusTeacherRepairAnchor } from "../../lib/reading-study/teacherRepairFocus";

export type ReadingLessonAuditQuestionItem = {
  questionId: number;
  passageNumber?: number;
};

type AuditFilter =
  | {
      kind: "all";
      label: string;
    }
  | {
      kind: "passage";
      passageNumber: number;
      label: string;
    }
  | {
      kind: "question";
      questionId: number;
      label: string;
    };

type ReadingLessonAuditWorkspaceProps = {
  readiness: ReadingLessonReadiness;
  questions: ReadingLessonAuditQuestionItem[];
};

type Tone = "ready" | "blocker" | "warning" | "suggestion";

function getSeverityRank(severity?: ReadingLessonReadinessIssueSeverity) {
  if (severity === "blocker") return 3;
  if (severity === "warning") return 2;
  if (severity === "suggestion") return 1;

  return 0;
}

function getSeverityIcon(severity?: ReadingLessonReadinessIssueSeverity) {
  if (severity === "blocker") return "⛔";
  if (severity === "warning") return "⚠️";
  if (severity === "suggestion") return "💡";

  return "✅";
}

function getToneStyle(tone: Tone, isActive = false) {
  if (isActive) {
    return {
      border: "1px solid #4f46e5",
      background: "#eef2ff",
      color: "#312e81",
    };
  }

  if (tone === "blocker") {
    return {
      border: "1px solid #fecaca",
      background: "#fff1f2",
      color: "#991b1b",
    };
  }

  if (tone === "warning") {
    return {
      border: "1px solid #fde68a",
      background: "#fffbeb",
      color: "#92400e",
    };
  }

  if (tone === "suggestion") {
    return {
      border: "1px solid #bae6fd",
      background: "#f0f9ff",
      color: "#075985",
    };
  }

  return {
    border: "1px solid #bbf7d0",
    background: "#f0fdf4",
    color: "#166534",
  };
}

function getAreaLabel(area: ReadingLessonReadinessIssue["area"]) {
  if (area === "exam") return "Exam";
  if (area === "review") return "Review";
  if (area === "study") return "Study";
  if (area === "lexicon") return "Vocab";
  return "Automation";
}

function getIssueStats(issues: ReadingLessonReadinessIssue[]) {
  return {
    total: issues.length,
    blockers: issues.filter((issue) => issue.severity === "blocker").length,
    warnings: issues.filter((issue) => issue.severity === "warning").length,
    suggestions: issues.filter((issue) => issue.severity === "suggestion")
      .length,
  };
}

function getWorstSeverity(
  issues: ReadingLessonReadinessIssue[],
): ReadingLessonReadinessIssueSeverity | undefined {
  return issues.reduce<ReadingLessonReadinessIssueSeverity | undefined>(
    (currentSeverity, issue) =>
      getSeverityRank(issue.severity) > getSeverityRank(currentSeverity)
        ? issue.severity
        : currentSeverity,
    undefined,
  );
}

function getToneFromSeverity(
  severity?: ReadingLessonReadinessIssueSeverity,
): Tone {
  if (severity === "blocker") return "blocker";
  if (severity === "warning") return "warning";
  if (severity === "suggestion") return "suggestion";

  return "ready";
}

function getQuestionLabelsForPassage({
  questions,
  passageNumber,
}: {
  questions: ReadingLessonAuditQuestionItem[];
  passageNumber: number;
}) {
  return new Set(
    questions
      .filter((question) => question.passageNumber === passageNumber)
      .map((question) => `Question ${question.questionId}`),
  );
}

function getIssuesForPassage({
  issues,
  questions,
  passageNumber,
}: {
  issues: ReadingLessonReadinessIssue[];
  questions: ReadingLessonAuditQuestionItem[];
  passageNumber: number;
}) {
  const questionLabels = getQuestionLabelsForPassage({
    questions,
    passageNumber,
  });

  return issues.filter((issue) => {
    // Lesson-scoped issues (e.g. sentence breakdown coverage) are true of
    // every passage in the lesson, not any one of them — without this they
    // silently vanished from every passage-filtered view and never
    // affected a passage tile's severity icon, even though the top-level
    // "all issues" summary already counted them correctly.
    if (issue.locationType === "lesson") {
      return true;
    }

    if (
      issue.locationType === "passage" &&
      issue.locationLabel === `Passage ${passageNumber}`
    ) {
      return true;
    }

    return (
      issue.locationType === "question" &&
      questionLabels.has(issue.locationLabel)
    );
  });
}

function getIssuesForQuestion({
  issues,
  questionId,
}: {
  issues: ReadingLessonReadinessIssue[];
  questionId: number;
}) {
  return issues.filter(
    (issue) =>
      issue.locationType === "question" &&
      issue.locationLabel === `Question ${questionId}`,
  );
}

function filterIssues({
  issues,
  questions,
  activeFilter,
}: {
  issues: ReadingLessonReadinessIssue[];
  questions: ReadingLessonAuditQuestionItem[];
  activeFilter: AuditFilter;
}) {
  if (activeFilter.kind === "all") return issues;

  if (activeFilter.kind === "passage") {
    return getIssuesForPassage({
      issues,
      questions,
      passageNumber: activeFilter.passageNumber,
    });
  }

  return getIssuesForQuestion({
    issues,
    questionId: activeFilter.questionId,
  });
}

function normalizeQuestions(questions: ReadingLessonAuditQuestionItem[]) {
  const seen = new Set<number>();

  return questions
    .filter((question) => {
      if (seen.has(question.questionId)) return false;

      seen.add(question.questionId);
      return true;
    })
    .sort((firstQuestion, secondQuestion) => {
      return firstQuestion.questionId - secondQuestion.questionId;
    });
}

function IssueCompactRow({ issue }: { issue: ReadingLessonReadinessIssue }) {
  return (
    <details
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        background: "#ffffff",
        padding: "9px 10px",
      }}
    >
      <summary
        style={{
          cursor: "pointer",
          color: "#0f172a",
          fontSize: 13,
          fontWeight: 850,
          lineHeight: 1.45,
        }}
      >
        {getSeverityIcon(issue.severity)} {issue.locationLabel} · {issue.title}
        <span
          style={{
            marginLeft: 6,
            color: "#64748b",
            fontSize: 11,
            fontWeight: 800,
          }}
        >
          {getAreaLabel(issue.area)}
        </span>
      </summary>

      <p
        style={{
          margin: "8px 0 0",
          color: "#64748b",
          fontSize: 12,
          lineHeight: 1.5,
        }}
      >
        {issue.description}
      </p>

      <p
        style={{
          margin: "6px 0 0",
          color: "#94a3b8",
          fontSize: 11,
          lineHeight: 1.45,
        }}
      >
        Data key: <code>{issue.suggestedDataKey}</code>
      </p>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          marginTop: 9,
        }}
      >
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();

            const didFocus = focusTeacherRepairAnchor(issue.anchorId);

            if (!didFocus) {
              window.location.hash = issue.anchorId;
            }
          }}
          style={{
            border: "1px solid #c7d2fe",
            borderRadius: 999,
            background: "#eef2ff",
            color: "#3730a3",
            padding: "6px 10px",
            fontSize: 11,
            fontWeight: 950,
            cursor: "pointer",
          }}
        >
          Jump to fix target
        </button>

        <span
          style={{
            color: "#94a3b8",
            fontSize: 11,
            lineHeight: 1.4,
          }}
        >
          #{issue.anchorId}
        </span>
      </div>
    </details>
  );
}

export function ReadingLessonAuditWorkspace({
  readiness,
  questions,
}: ReadingLessonAuditWorkspaceProps) {
  const [activeFilter, setActiveFilter] = useState<AuditFilter>({
    kind: "all",
    label: "All issues",
  });

  const issues = useMemo(
    () => buildReadingLessonReadinessIssues(readiness),
    [readiness],
  );

  const normalizedQuestions = useMemo(
    () => normalizeQuestions(questions),
    [questions],
  );

  const filteredIssues = useMemo(
    () =>
      filterIssues({
        issues,
        questions: normalizedQuestions,
        activeFilter,
      }),
    [activeFilter, issues, normalizedQuestions],
  );

  const filteredStats = getIssueStats(filteredIssues);

  const topFilteredIssues = filteredIssues.slice(0, 8);

  return (
    <section
      style={{
        border: "1px solid #dbeafe",
        borderRadius: 20,
        background: "#f8fafc",
        padding: 14,
        display: "grid",
        gap: 14,
      }}
    >
      <div>
        <p
          style={{
            margin: "0 0 6px",
            color: "#1d4ed8",
            fontSize: 12,
            fontWeight: 950,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          Passage health
        </p>

        <h3
          style={{
            margin: 0,
            color: "#0f172a",
            fontSize: 18,
          }}
        >
          Select a passage to inspect
        </h3>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 10,
        }}
      >
        {readiness.passageNumbers.map((passageNumber) => {
          const passageIssues = getIssuesForPassage({
            issues,
            questions: normalizedQuestions,
            passageNumber,
          });

          const stats = getIssueStats(passageIssues);
          const worstSeverity = getWorstSeverity(passageIssues);
          const tone = getToneFromSeverity(worstSeverity);

          const isActive =
            activeFilter.kind === "passage" &&
            activeFilter.passageNumber === passageNumber;

          return (
            <button
              key={passageNumber}
              type="button"
              onClick={() =>
                setActiveFilter({
                  kind: "passage",
                  passageNumber,
                  label: `Passage ${passageNumber}`,
                })
              }
              style={{
                ...getToneStyle(tone, isActive),
                borderRadius: 18,
                padding: 14,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                  alignItems: "center",
                }}
              >
                <strong
                  style={{
                    fontSize: 15,
                    color: "inherit",
                  }}
                >
                  Passage {passageNumber}
                </strong>

                <span style={{ fontSize: 17 }}>
                  {getSeverityIcon(worstSeverity)}
                </span>
              </div>

              <p
                style={{
                  margin: "8px 0 0",
                  fontSize: 12,
                  lineHeight: 1.45,
                  color: "inherit",
                  opacity: 0.88,
                }}
              >
                {stats.total === 0
                  ? "No issues detected"
                  : `${stats.warnings} warning(s) · ${stats.suggestions} suggestion(s)`}
              </p>

              {passageIssues.length > 0 ? (
                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: 11,
                    lineHeight: 1.4,
                    color: "inherit",
                    opacity: 0.75,
                  }}
                >
                  Top issue: {passageIssues[0]?.title}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 18,
          background: "#ffffff",
          padding: 14,
          display: "grid",
          gap: 10,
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
            <p
              style={{
                margin: "0 0 4px",
                color: "#475569",
                fontSize: 12,
                fontWeight: 950,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              Selected details
            </p>

            <h3
              style={{
                margin: 0,
                color: "#0f172a",
                fontSize: 16,
              }}
            >
              {activeFilter.label}
            </h3>

            <p
              style={{
                margin: "5px 0 0",
                color: "#64748b",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              {filteredStats.total} issue(s): {filteredStats.blockers} blockers ·{" "}
              {filteredStats.warnings} warnings · {filteredStats.suggestions}{" "}
              suggestions
            </p>
          </div>

          {activeFilter.kind !== "all" ? (
            <button
              type="button"
              onClick={() =>
                setActiveFilter({
                  kind: "all",
                  label: "All issues",
                })
              }
              style={{
                border: "1px solid #cbd5e1",
                background: "#f8fafc",
                color: "#334155",
                borderRadius: 999,
                padding: "7px 10px",
                fontSize: 11,
                fontWeight: 950,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              Show all
            </button>
          ) : null}
        </div>

        {topFilteredIssues.length > 0 ? (
          <div style={{ display: "grid", gap: 8 }}>
            {topFilteredIssues.map((issue) => (
              <IssueCompactRow key={issue.id} issue={issue} />
            ))}
          </div>
        ) : (
          <p
            style={{
              margin: 0,
              color: "#166534",
              fontSize: 13,
              lineHeight: 1.5,
              fontWeight: 850,
            }}
          >
            No issues detected for this selection.
          </p>
        )}

        {filteredIssues.length > topFilteredIssues.length ? (
          <p
            style={{
              margin: 0,
              color: "#64748b",
              fontSize: 12,
              lineHeight: 1.5,
              fontWeight: 750,
            }}
          >
            Showing top {topFilteredIssues.length}.{" "}
            {filteredIssues.length - topFilteredIssues.length} lower-priority
            issue(s) hidden.
          </p>
        ) : null}
      </div>

      <details
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 18,
          background: "#ffffff",
          padding: 12,
        }}
      >
        <summary
          style={{
            cursor: "pointer",
            color: "#0f172a",
            fontSize: 13,
            fontWeight: 950,
          }}
        >
          Question coverage
        </summary>

        <p
          style={{
            margin: "8px 0 10px",
            color: "#64748b",
            fontSize: 12,
            lineHeight: 1.45,
          }}
        >
          Open this only when you want to inspect individual question metadata.
        </p>

        <div
          style={{
            display: "flex",
            gap: 7,
            flexWrap: "wrap",
          }}
        >
          {normalizedQuestions.map((question) => {
            const questionIssues = getIssuesForQuestion({
              issues,
              questionId: question.questionId,
            });

            const severity = getWorstSeverity(questionIssues);
            const tone = getToneFromSeverity(severity);

            const isActive =
              activeFilter.kind === "question" &&
              activeFilter.questionId === question.questionId;

            return (
              <button
                key={question.questionId}
                type="button"
                onClick={() =>
                  setActiveFilter({
                    kind: "question",
                    questionId: question.questionId,
                    label: `Question ${question.questionId}`,
                  })
                }
                style={{
                  ...getToneStyle(tone, isActive),
                  width: 42,
                  minHeight: 34,
                  borderRadius: 12,
                  fontSize: 11,
                  fontWeight: 950,
                  cursor: "pointer",
                }}
                title={`Question ${question.questionId}`}
              >
                {question.questionId}
                <span style={{ marginLeft: 2 }}>
                  {getSeverityIcon(severity)}
                </span>
              </button>
            );
          })}
        </div>
      </details>
    </section>
  );
}