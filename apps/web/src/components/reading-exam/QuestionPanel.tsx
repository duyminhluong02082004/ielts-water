import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";
import type { AttemptAnnotation } from "../../types/learning.types";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";
import styles from "../../styles/readingExam.module.css";
import { QuestionGroupRenderer } from "./QuestionGroupRenderer";
import type {
  QuestionLanguageHelpContext,
  QuestionManualLexiconRenderContext,
} from "./QuestionAnnotationText";

type QuestionAnnotationSelectionPayload = {
  annotationId: string;
  rect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
};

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

  // Question Annotation (Task 09). See QuestionGroupRenderer's props of
  // the same names — omit onSelectAnnotation for fully read-only
  // rendering (post-submit).
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;

  // Question-Type Guidance (Task 09, Layer 1). See QuestionGroupRenderer's
  // prop of the same name.
  showQuestionTypeGuidance: boolean;

  // Question Language Help (V1). See QuestionGroupRenderer's prop of the
  // same name — omit entirely to render no Language Help affordances at
  // all (pre-submit Strict Exam).
  languageHelp?: QuestionLanguageHelpContext;

  // RD-08: passage-side "Show/Hide Hint Locations" (Practice only). See
  // QuestionGroupRenderer's prop of the same name — omit entirely (as
  // every non-Practice call site already does) to leave each group's own
  // local hint-panel toggle fully independent, exactly as before this
  // feature existed.
  isPassageAssistModeActive?: boolean;

  // Batch 4. See QuestionGroupRenderer's prop of the same name — omit
  // entirely to render no Manual Lexicon marks (Practice, Exam, or Review
  // with My Lexicon mode off).
  manualLexicon?: QuestionManualLexiconRenderContext;

  // Historical Attempt Review only — see QuestionGroupRenderer's prop of
  // the same name. Undefined in every live context.
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>;

  // Original Task #2 (Review Learning Flow Cleanup). See
  // QuestionGroupRenderer's props of the same names — both omitted (as
  // every Practice/Exam call site already does by simply not passing them)
  // renders no "Study this paragraph" link anywhere.
  paragraphIds?: ReadonlySet<string>;
  onStudyParagraph?: (paragraphId: string) => void;
  renderReviewExtra?: (question: ReadingQuestion) => React.ReactNode;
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
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  showQuestionTypeGuidance,
  languageHelp,
  isPassageAssistModeActive,
  manualLexicon,
  historicalResults,
  paragraphIds,
  onStudyParagraph,
  renderReviewExtra,
}: QuestionPanelProps) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Câu hỏi</h2>
        <p className={styles.panelHint}>
          {submitted
            ? "Chế độ Xem lại đang bật. Các câu trả lời bạn đã nộp sẽ không thể chỉnh sửa."
            : "Chế độ Thi giữ giao diện đơn giản, giống với bài thi IELTS trên máy tính."}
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
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            showQuestionTypeGuidance={showQuestionTypeGuidance}
            languageHelp={languageHelp}
            isPassageAssistModeActive={isPassageAssistModeActive}
            manualLexicon={manualLexicon}
            historicalResults={historicalResults}
            paragraphIds={paragraphIds}
            onStudyParagraph={onStudyParagraph}
            renderReviewExtra={renderReviewExtra}
          />
        ))}
      </div>
    </section>
  );
}