import type { ReadingLessonReadiness } from "../../lib/reading-study/readingLessonReadiness";
import {
  buildReadingLessonReadinessIssues,
  getReadingLessonReadinessIssueStats,
  type ReadingLessonReadinessIssue,
  type ReadingLessonReadinessIssueSeverity,
} from "../../lib/reading-study/readingLessonReadinessIssues";

type ReadingLessonProblemsPanelProps = {
  readiness?: ReadingLessonReadiness;
  issues?: ReadingLessonReadinessIssue[];
  filterLabel?: string;
};

function getSeverityIcon(severity: ReadingLessonReadinessIssueSeverity) {
  if (severity === "blocker") return "⛔";
  if (severity === "warning") return "⚠️";
  return "💡";
}

function getSeverityColor(severity: ReadingLessonReadinessIssueSeverity) {
  if (severity === "blocker") {
    return {
      background: "#fee2e2",
      color: "#991b1b",
      border: "1px solid #fecaca",
    };
  }

  if (severity === "warning") {
    return {
      background: "#fef3c7",
      color: "#92400e",
      border: "1px solid #fde68a",
    };
  }

  return {
    background: "#e0f2fe",
    color: "#075985",
    border: "1px solid #bae6fd",
  };
}

function getAreaLabel(area: ReadingLessonReadinessIssue["area"]) {
  if (area === "exam") return "Exam";
  if (area === "review") return "Review";
  if (area === "study") return "Study";
  if (area === "lexicon") return "Lexicon";
  return "Automation";
}

function groupIssuesBySeverity(issues: ReadingLessonReadinessIssue[]) {
  return {
    blockers: issues.filter((issue) => issue.severity === "blocker"),
    warnings: issues.filter((issue) => issue.severity === "warning"),
    suggestions: issues.filter((issue) => issue.severity === "suggestion"),
  };
}

function IssueRow({ issue }: { issue: ReadingLessonReadinessIssue }) {
  return (
    <article
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: 14,
        background: "#ffffff",
        padding: 12,
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "auto minmax(0, 1fr) auto",
          gap: 10,
          alignItems: "flex-start",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            fontSize: 16,
            lineHeight: 1.2,
          }}
        >
          {getSeverityIcon(issue.severity)}
        </span>

        <div>
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              flexWrap: "wrap",
              marginBottom: 4,
            }}
          >
            <strong
              style={{
                color: "#0f172a",
                fontSize: 13,
              }}
            >
              {issue.locationLabel}
            </strong>

            <span
              style={{
                borderRadius: 999,
                padding: "2px 7px",
                background: "#f1f5f9",
                color: "#475569",
                fontSize: 11,
                fontWeight: 850,
              }}
            >
              {getAreaLabel(issue.area)}
            </span>
          </div>

          <h4
            style={{
              margin: 0,
              color: "#0f172a",
              fontSize: 14,
            }}
          >
            {issue.title}
          </h4>

          <p
            style={{
              margin: "5px 0 0",
              color: "#64748b",
              fontSize: 12,
              lineHeight: 1.45,
            }}
          >
            {issue.description}
          </p>

          <p
            style={{
              margin: "7px 0 0",
              color: "#94a3b8",
              fontSize: 11,
              lineHeight: 1.4,
            }}
          >
            Data key: <code>{issue.suggestedDataKey}</code>
          </p>
        </div>

        <a
          href={`#${issue.anchorId}`}
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 999,
            padding: "6px 9px",
            color: "#334155",
            background: "#f8fafc",
            textDecoration: "none",
            fontSize: 11,
            fontWeight: 950,
            whiteSpace: "nowrap",
          }}
          title="This will jump to the matching editor section when the teacher editor is added."
        >
          {issue.fixLabel}
        </a>
      </div>
    </article>
  );
}

export function ReadingLessonProblemsPanel({
  readiness,
  issues: providedIssues,
  filterLabel = "All issues",
}: ReadingLessonProblemsPanelProps) {
  const issues =
    providedIssues ??
    (readiness ? buildReadingLessonReadinessIssues(readiness) : []);
  const stats = getReadingLessonReadinessIssueStats(issues);
  const groupedIssues = groupIssuesBySeverity(issues);

  const topIssues = [
    ...groupedIssues.blockers,
    ...groupedIssues.warnings,
    ...groupedIssues.suggestions,
  ].slice(0, 12);

  if (issues.length === 0) {
    return (
      <section
        style={{
          border: "1px solid #bbf7d0",
          borderRadius: 18,
          background: "#f0fdf4",
          padding: 14,
        }}
      >
        <p
          style={{
            margin: 0,
            color: "#166534",
            fontSize: 13,
            lineHeight: 1.5,
            fontWeight: 850,
          }}
        >
          No readiness problems detected. This lesson is in excellent shape.
        </p>
      </section>
    );
  }

  return (
    <section
      style={{
        border: "1px solid #dbeafe",
        borderRadius: 18,
        background: "#f8fafc",
        padding: 14,
        display: "grid",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          alignItems: "flex-start",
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
            Problems panel
          </p>

          <h3
            style={{
                margin: 0,
                color: "#0f172a",
                fontSize: 18,
            }}
            >
            {stats.total} issue(s) detected
            </h3>

            <p
            style={{
                margin: "4px 0 0",
                color: "#475569",
                fontSize: 12,
                fontWeight: 850,
            }}
            >
            Filter: {filterLabel}
            </p>

          <p
            style={{
              margin: "6px 0 0",
              color: "#64748b",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            This behaves like a lightweight VS Code Problems list for lesson
            authors. Later, each fix button will jump to the matching editor
            section.
          </p>
        </div>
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
            ...getSeverityColor("blocker"),
            borderRadius: 14,
            padding: 10,
          }}
        >
          <strong>{stats.blockers}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11 }}>blockers</p>
        </div>

        <div
          style={{
            ...getSeverityColor("warning"),
            borderRadius: 14,
            padding: 10,
          }}
        >
          <strong>{stats.warnings}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11 }}>warnings</p>
        </div>

        <div
          style={{
            ...getSeverityColor("suggestion"),
            borderRadius: 14,
            padding: 10,
          }}
        >
          <strong>{stats.suggestions}</strong>
          <p style={{ margin: "2px 0 0", fontSize: 11 }}>suggestions</p>
        </div>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        {topIssues.map((issue) => (
          <IssueRow key={issue.id} issue={issue} />
        ))}
      </div>

      {issues.length > topIssues.length ? (
        <p
          style={{
            margin: 0,
            color: "#64748b",
            fontSize: 12,
            lineHeight: 1.5,
            fontWeight: 750,
          }}
        >
          Showing top {topIssues.length} issues. {issues.length - topIssues.length}{" "}
          lower-priority issue(s) are hidden for attention control.
        </p>
      ) : null}
    </section>
  );
}