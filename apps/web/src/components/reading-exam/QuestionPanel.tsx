import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";
import styles from "../../styles/readingExam.module.css";
import { QuestionGroupRenderer } from "./QuestionGroupRenderer";

type QuestionPanelProps = {
  questions: ReadingQuestion[];
  questionGroups: ReadingQuestionGroup[];
  answers: Record<number, string>;
  submitted: boolean;
  activeQuestionId: number | null;
  activeEvidence: {
  text: string;
  questionId: number;
  questionNumber: number;
} | null;
onToggleEvidence: (evidence: string, questionId?: number) => void;

  onAnswerChange: (questionId: number, value: string) => void;
  onJumpToQuestionFromSummary: (questionId: number) => void;

  // Historical Attempt Review only — see QuestionGroupRenderer's prop of
  // the same name. Undefined in every live context.
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>;
};

export function QuestionPanel({
  questions,
  questionGroups,
  answers,
  submitted,
  activeQuestionId,
  activeEvidence,
  onAnswerChange,
  onToggleEvidence,
  historicalResults,
}: QuestionPanelProps) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Questions</h2>
        <p className={styles.panelHint}>
          {submitted
            ? "Review Mode is active. Your submitted answers are locked."
            : "Exam Mode keeps the interface simple, similar to computer-based IELTS."}
        </p>
      </div>

      <div id="questions-scroll-area" className={styles.panelBody}>
        {questionGroups.map((group) => (
          <QuestionGroupRenderer
            key={group.id}
            group={group}
            questions={questions}
            answers={answers}
            submitted={submitted}
            activeQuestionId={activeQuestionId}
            activeEvidence={activeEvidence}
            onAnswerChange={onAnswerChange}
            onToggleEvidence={onToggleEvidence}
            historicalResults={historicalResults}
          />
        ))}
      </div>
    </section>
  );
}