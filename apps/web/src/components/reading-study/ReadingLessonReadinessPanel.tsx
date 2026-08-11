import type { ReadingLessonWithStudyData } from "../../lib/reading-study/readingStudyResolver";
import type { LessonReadinessStatus } from "../../lib/reading-study/readingLessonReadiness";
import { getReadingLessonAuthoringWorkflow } from "../../lib/reading-study/readingLessonAuthoringWorkflow";
import {
  buildReadingLessonReadinessIssues,
  getReadingLessonReadinessIssueStats,
} from "../../lib/reading-study/readingLessonReadinessIssues";

import {
  ReadingLessonAuditWorkspace,
  type ReadingLessonAuditQuestionItem,
} from "./ReadingLessonAuditWorkspace";
import { ReadingLessonTeacherRepairMock } from "./ReadingLessonTeacherRepairMock";
type ReadingLessonReadinessPanelProps = {
  lesson: ReadingLessonWithStudyData;
};

function getStatusLabel(status: LessonReadinessStatus) {
  if (status === "ready") return "Ready";
  if (status === "partial") return "Partial";
  return "Missing";
}

function getStatusColor(status: LessonReadinessStatus) {
  if (status === "ready") return "#16a34a";
  if (status === "partial") return "#d97706";
  return "#dc2626";
}

function inferPassageNumberFromQuestionNumber(questionNumber: number) {
  if (questionNumber >= 1 && questionNumber <= 13) return 1;
  if (questionNumber >= 14 && questionNumber <= 26) return 2;
  if (questionNumber >= 27 && questionNumber <= 40) return 3;

  return undefined;
}

function getTeacherSummary({
  currentBestPublishLabel,
}: {
  currentBestPublishLabel: string;
}) {
  return `This lesson can currently be used at the ${currentBestPublishLabel} level. Improve the locked layers below to unlock the full Reading ecosystem.`;
}

function getOptionIcon({
  enabled,
  isCurrent,
}: {
  enabled: boolean;
  isCurrent: boolean;
}) {
  if (isCurrent) return "⭐";
  if (enabled) return "✅";

  return "🔒";
}

function getOptionTone({
  enabled,
  isCurrent,
}: {
  enabled: boolean;
  isCurrent: boolean;
}) {
  if (isCurrent) {
    return {
      border: "1px solid #c7d2fe",
      background: "#eef2ff",
      color: "#3730a3",
    };
  }

  if (enabled) {
    return {
      border: "1px solid #bbf7d0",
      background: "#f0fdf4",
      color: "#166534",
    };
  }

  return {
    border: "1px solid #e2e8f0",
    background: "#ffffff",
    color: "#64748b",
  };
}

function buildAuditQuestionItems(
  lesson: ReadingLessonWithStudyData,
): ReadingLessonAuditQuestionItem[] {
  return lesson.questions.map((question) => {
    const questionId = question.questionNumber || question.id;

    return {
      questionId,
      passageNumber:
        question.passageNumber ??
        lesson.passageNumber ??
        inferPassageNumberFromQuestionNumber(questionId),
    };
  });
}

export function ReadingLessonReadinessPanel({
  lesson,
}: ReadingLessonReadinessPanelProps) {
  const workflow = getReadingLessonAuthoringWorkflow(lesson);
  const readiness = workflow.readiness;

  const issues = buildReadingLessonReadinessIssues(readiness);
  const issueStats = getReadingLessonReadinessIssueStats(issues);
  const auditQuestions = buildAuditQuestionItems(lesson);

  return (
    <section
      style={{
        border: "1px solid #c7d2fe",
        borderRadius: 24,
        background: "#ffffff",
        padding: 18,
        display: "grid",
        gap: 16,
      }}
    >
      <div
        style={{
          display: "grid",
          gap: 10,
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: 12,
            fontWeight: 950,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: "#4f46e5",
          }}
        >
          Teacher Preview · Lesson Health
        </p>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 14,
            alignItems: "flex-start",
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: 26,
                color: "#0f172a",
              }}
            >
              {readiness.readinessScore}% ready ·{" "}
              {workflow.currentBestPublishLabel}
            </h2>

            <p
              style={{
                margin: "7px 0 0",
                color: "#64748b",
                fontSize: 13,
                lineHeight: 1.5,
                maxWidth: 680,
              }}
            >
              {getTeacherSummary({
                currentBestPublishLabel: workflow.currentBestPublishLabel,
              })}
            </p>
          </div>

          <strong
            style={{
              borderRadius: 999,
              padding: "7px 11px",
              background: "#f8fafc",
              color: getStatusColor(readiness.overallStatus),
              border: "1px solid #e2e8f0",
              fontSize: 12,
              whiteSpace: "nowrap",
            }}
          >
            {getStatusLabel(readiness.overallStatus)}
          </strong>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          <div
            style={{
              border: "1px solid #fecaca",
              background: "#fff1f2",
              borderRadius: 16,
              padding: 12,
              color: "#991b1b",
            }}
          >
            <strong style={{ fontSize: 18 }}>{issueStats.blockers}</strong>
            <p style={{ margin: "3px 0 0", fontSize: 12 }}>blockers</p>
          </div>

          <div
            style={{
              border: "1px solid #fde68a",
              background: "#fffbeb",
              borderRadius: 16,
              padding: 12,
              color: "#92400e",
            }}
          >
            <strong style={{ fontSize: 18 }}>{issueStats.warnings}</strong>
            <p style={{ margin: "3px 0 0", fontSize: 12 }}>warnings</p>
          </div>

          <div
            style={{
              border: "1px solid #bae6fd",
              background: "#f0f9ff",
              borderRadius: 16,
              padding: 12,
              color: "#075985",
            }}
          >
            <strong style={{ fontSize: 18 }}>{issueStats.suggestions}</strong>
            <p style={{ margin: "3px 0 0", fontSize: 12 }}>suggestions</p>
          </div>
        </div>
      </div>

      {workflow.primaryNextAction ? (
        <div
          style={{
            border: "1px solid #fed7aa",
            borderRadius: 18,
            background: "#fff7ed",
            padding: 14,
          }}
        >
          <p
            style={{
              margin: "0 0 6px",
              color: "#c2410c",
              fontSize: 12,
              fontWeight: 950,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            Next best fix
          </p>

          <h3
            style={{
              margin: 0,
              color: "#0f172a",
              fontSize: 17,
            }}
          >
            {workflow.primaryNextAction.title}
          </h3>

          <p
            style={{
              margin: "6px 0 0",
              color: "#7c2d12",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            {workflow.primaryNextAction.description}
          </p>
        </div>
      ) : null}

      <div
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 20,
          background: "#f8fafc",
          padding: 14,
        }}
      >
        <p
          style={{
            margin: "0 0 10px",
            color: "#475569",
            fontSize: 12,
            fontWeight: 950,
            letterSpacing: "0.09em",
            textTransform: "uppercase",
          }}
        >
          Publish ladder
        </p>

        <div
          style={{
            display: "grid",
            gap: 8,
          }}
        >
          {workflow.publishOptions.map((option) => {
            const isCurrent =
              option.level === workflow.currentBestPublishLevel;

            return (
              <article
                key={option.level}
                style={{
                  ...getOptionTone({
                    enabled: option.enabled,
                    isCurrent,
                  }),
                  borderRadius: 14,
                  padding: 12,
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
                      fontSize: 13,
                      color: "inherit",
                    }}
                  >
                    {getOptionIcon({
                      enabled: option.enabled,
                      isCurrent,
                    })}{" "}
                    {option.label}
                  </strong>

                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 950,
                      color: "inherit",
                      opacity: 0.85,
                    }}
                  >
                    {isCurrent
                      ? "Current"
                      : option.enabled
                        ? "Available"
                        : "Locked"}
                  </span>
                </div>

                {!option.enabled && option.blockedBy.length > 0 ? (
                  <p
                    style={{
                      margin: "6px 0 0",
                      color: "inherit",
                      opacity: 0.82,
                      fontSize: 12,
                      lineHeight: 1.45,
                    }}
                  >
                    Blocked by: {option.blockedBy.join(" · ")}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>

      <ReadingLessonAuditWorkspace
        readiness={readiness}
        questions={auditQuestions}
      />
      <ReadingLessonTeacherRepairMock lesson={lesson} readiness={readiness} />

      <details
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 18,
          background: "#f8fafc",
          padding: 14,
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
          Advanced audit details
        </summary>

        <div
          style={{
            display: "grid",
            gap: 12,
            marginTop: 12,
          }}
        >
          <div>
            <h3
              style={{
                margin: "0 0 8px",
                color: "#0f172a",
                fontSize: 14,
              }}
            >
              Readiness areas
            </h3>

            <div style={{ display: "grid", gap: 8 }}>
              {readiness.items.map((item) => (
                <article
                  key={item.label}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 12,
                    background: "#ffffff",
                    padding: 10,
                  }}
                >
                  <strong
                    style={{
                      color: "#0f172a",
                      fontSize: 13,
                    }}
                  >
                    {item.label}
                  </strong>

                  <p
                    style={{
                      margin: "4px 0 0",
                      color: "#64748b",
                      fontSize: 12,
                      lineHeight: 1.45,
                    }}
                  >
                    {item.message}
                  </p>
                </article>
              ))}
            </div>
          </div>

          {readiness.warnings.length > 0 ? (
            <div>
              <h3
                style={{
                  margin: "0 0 8px",
                  color: "#0f172a",
                  fontSize: 14,
                }}
              >
                Warnings
              </h3>

              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  color: "#78350f",
                  fontSize: 12,
                  lineHeight: 1.6,
                }}
              >
                {readiness.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {readiness.nextActions.length > 0 ? (
            <div>
              <h3
                style={{
                  margin: "0 0 8px",
                  color: "#0f172a",
                  fontSize: 14,
                }}
              >
                Full action list
              </h3>

              <div style={{ display: "grid", gap: 8 }}>
                {readiness.nextActions.map((action) => (
                  <article
                    key={action.id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 12,
                      background: "#ffffff",
                      padding: 10,
                    }}
                  >
                    <strong
                      style={{
                        color: "#0f172a",
                        fontSize: 13,
                      }}
                    >
                      {action.title}
                    </strong>

                    <p
                      style={{
                        margin: "4px 0 0",
                        color: "#64748b",
                        fontSize: 12,
                        lineHeight: 1.45,
                      }}
                    >
                      {action.description}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}