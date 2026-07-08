import type { ReadingLessonReadiness } from "../../lib/reading-study/readingLessonReadiness";
import type { ReadingLessonWithStudyData } from "../../lib/reading-study/readingStudyResolver";
import {
  buildReadingLessonReadinessIssues,
  type ReadingLessonReadinessIssue,
} from "../../lib/reading-study/readingLessonReadinessIssues";

type ReadingLessonTeacherRepairMockProps = {
  lesson: ReadingLessonWithStudyData;
  readiness: ReadingLessonReadiness;
};

type RepairTargetGroup = {
  anchorId: string;
  area: ReadingLessonReadinessIssue["area"];
  locationLabel: string;
  issues: ReadingLessonReadinessIssue[];
};

function getAreaLabel(area: ReadingLessonReadinessIssue["area"]) {
  if (area === "exam") return "Exam / Practice";
  if (area === "review") return "Review";
  if (area === "study") return "Study Mode";
  if (area === "lexicon") return "Lexicon / Vocab Pack";

  return "Automation";
}

function getRepairTargetTitle(target: RepairTargetGroup) {
  if (target.area === "study") {
    return `${target.locationLabel} · Study repair`;
  }

  if (target.area === "lexicon") {
    return `${target.locationLabel} · Vocabulary repair`;
  }

  if (target.area === "review") {
    return `${target.locationLabel} · Review repair`;
  }

  if (target.area === "exam") {
    return `${target.locationLabel} · Core question repair`;
  }

  return `${target.locationLabel} · Metadata repair`;
}

function groupIssuesByAnchorId(
  issues: ReadingLessonReadinessIssue[],
): RepairTargetGroup[] {
  const groupMap = new Map<string, RepairTargetGroup>();

  for (const issue of issues) {
    const existingGroup = groupMap.get(issue.anchorId);

    if (existingGroup) {
      existingGroup.issues.push(issue);
      continue;
    }

    groupMap.set(issue.anchorId, {
      anchorId: issue.anchorId,
      area: issue.area,
      locationLabel: issue.locationLabel,
      issues: [issue],
    });
  }

  return Array.from(groupMap.values());
}

function getUniqueDataKeys(issues: ReadingLessonReadinessIssue[]) {
  return Array.from(new Set(issues.map((issue) => issue.suggestedDataKey)));
}

function getSeverityIcon(severity: ReadingLessonReadinessIssue["severity"]) {
  if (severity === "blocker") return "⛔";
  if (severity === "warning") return "⚠️";

  return "💡";
}

export function ReadingLessonTeacherRepairMock({
  lesson,
  readiness,
}: ReadingLessonTeacherRepairMockProps) {
  const issues = buildReadingLessonReadinessIssues(readiness);
  const repairTargets = groupIssuesByAnchorId(issues);

  if (repairTargets.length === 0) {
    return null;
  }

  return (
    <details
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: 20,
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
        Teacher repair targets · mock editor layer
      </summary>

      <p
        style={{
          margin: "10px 0 12px",
          color: "#64748b",
          fontSize: 12,
          lineHeight: 1.5,
        }}
      >
        These are placeholder repair boxes for{" "}
        <strong>{lesson.title}</strong>. Later, each box will contain real
        manual fields or an AI repair prompt.
      </p>

      <div
        style={{
          display: "grid",
          gap: 10,
        }}
      >
        {repairTargets.map((target) => {
          const dataKeys = getUniqueDataKeys(target.issues);

          return (
            <article
              key={target.anchorId}
              id={target.anchorId}
              style={{
                scrollMarginTop: 100,
                border: "1px solid #dbeafe",
                borderRadius: 16,
                background: "#ffffff",
                padding: 14,
              }}
            >
              <p
                style={{
                  margin: "0 0 6px",
                  color: "#4f46e5",
                  fontSize: 11,
                  fontWeight: 950,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                }}
              >
                {getAreaLabel(target.area)}
              </p>

              <h3
                style={{
                  margin: 0,
                  color: "#0f172a",
                  fontSize: 15,
                }}
              >
                {getRepairTargetTitle(target)}
              </h3>

              <div
                style={{
                  display: "grid",
                  gap: 7,
                  marginTop: 10,
                }}
              >
                {target.issues.map((issue) => (
                  <div
                    key={issue.id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 12,
                      background: "#f8fafc",
                      padding: 10,
                    }}
                  >
                    <strong
                      style={{
                        color: "#0f172a",
                        fontSize: 12,
                      }}
                    >
                      {getSeverityIcon(issue.severity)} {issue.title}
                    </strong>

                    <p
                      style={{
                        margin: "4px 0 0",
                        color: "#64748b",
                        fontSize: 12,
                        lineHeight: 1.45,
                      }}
                    >
                      {issue.description}
                    </p>
                  </div>
                ))}
              </div>

              <div
                style={{
                  display: "grid",
                  gap: 8,
                  marginTop: 12,
                  border: "1px dashed #cbd5e1",
                  borderRadius: 14,
                  background: "#f8fafc",
                  padding: 12,
                }}
              >
                <strong
                  style={{
                    color: "#334155",
                    fontSize: 12,
                  }}
                >
                  Future repair options
                </strong>

                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    disabled
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRadius: 999,
                      background: "#ffffff",
                      color: "#64748b",
                      padding: "7px 10px",
                      fontSize: 11,
                      fontWeight: 950,
                    }}
                  >
                    Edit manually
                  </button>

                  <button
                    type="button"
                    disabled
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRadius: 999,
                      background: "#ffffff",
                      color: "#64748b",
                      padding: "7px 10px",
                      fontSize: 11,
                      fontWeight: 950,
                    }}
                  >
                    Regenerate with prompt
                  </button>
                </div>

                <p
                  style={{
                    margin: 0,
                    color: "#94a3b8",
                    fontSize: 11,
                    lineHeight: 1.45,
                  }}
                >
                  Data target:{" "}
                  {dataKeys.map((dataKey) => (
                    <code key={dataKey} style={{ marginRight: 6 }}>
                      {dataKey}
                    </code>
                  ))}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </details>
  );
}