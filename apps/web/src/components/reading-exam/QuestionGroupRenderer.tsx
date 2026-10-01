import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";
import type { AttemptAnnotation } from "../../types/learning.types";
import { formatAnswerLimitClause } from "../../lib/reading/answerLimitIntegrity";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";
import styles from "../../styles/readingExam.module.css";
import { MatchingHeadingsQuestion } from "./question-types/MatchingHeadingsQuestion";
import { MatchingInformationQuestion } from "./question-types/MatchingInformationQuestion";
import { MultipleChoiceQuestion } from "./question-types/MultipleChoiceQuestion";
import { MultipleSelectionQuestion } from "./question-types/MultipleSelectionQuestion";
import { TFNGQuestion } from "./question-types/TFNGQuestion";
import {
  QuestionAnnotationText,
  type QuestionLanguageHelpContext,
  type QuestionManualLexiconRenderContext,
} from "./QuestionAnnotationText";
import { QuestionTypeGuidanceDisclosure } from "./QuestionTypeGuidanceDisclosure";
import { QuestionLanguageHelpBundleTrigger } from "./QuestionLanguageHelpBundleTrigger";
import { getGroupOptionPoolId } from "../../lib/reading/questionLanguageHelp";
import { useState } from "react";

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

type QuestionGroupRendererProps = {
  group: ReadingQuestionGroup;
  questions: ReadingQuestion[];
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

  // Question Annotation (Task 09). `annotations` is the full attempt
  // annotation list (passage + question); each annotatable region filters
  // it down to its own matches — see QuestionAnnotationText. Omit
  // onSelectAnnotation (undefined) to render every question annotation
  // read-only, with no click handler — this is how immediate/historical
  // post-submit Review renders them (see section 17 of the Task 09 brief).
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;

  // Question-Type Guidance (Task 09, Layer 1). Free, uncosted "How to
  // answer this" disclosure. False in pre-submit Strict Exam only — see
  // ReadingExamPage's showQuestionTypeGuidance derivation.
  showQuestionTypeGuidance: boolean;

  // Question Language Help (V1). Omit entirely to render no Language Help
  // affordances anywhere in this group (pre-submit Strict Exam).
  languageHelp?: QuestionLanguageHelpContext;

  // RD-08: passage-side "Show/Hide Hint Locations" (Practice only, see
  // ReadingExamPage's isAssistModeActive). Purely a visibility signal —
  // never read for anything wallet-related. Omit entirely (every non-
  // Practice call site already does, via QuestionPanel) to leave this
  // group's own local isHintPanelOpen fully independent, exactly as
  // before this coordination existed. See the sync effect below for the
  // exact transition semantics.
  isPassageAssistModeActive?: boolean;

  // Batch 4: saved question-side Manual Lexicon marks. Deliberately NOT
  // gated by isHintPanelOpen below — unlike Question-Type Guidance/Language
  // Help, Manual Lexicon visibility follows the existing consolidated My
  // Lexicon toggle one level up (ReadingExamPage/the attempts page), which
  // is a separate concern from "Show hints". Omit entirely to render no
  // Manual Lexicon marks (every Practice/Exam call site already omits it by
  // simply never passing it — see ReadingExamPage.tsx).
  manualLexicon?: QuestionManualLexiconRenderContext;

  // Historical Attempt Review only — when supplied, per-question
  // correctness/answer-key display comes from the persisted attempt's
  // stored result instead of a live comparison against question.correctAnswer.
  // Undefined in every live (in-progress or just-submitted) context, where
  // existing live-scoring behavior is unchanged.
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>;

  // Original Task #2 (Review Learning Flow Cleanup): powers the contextual
  // "Study this paragraph" link on a question's Evidence block. `evidence`
  // is only ever treated as a real paragraph locator when it exactly
  // matches one of these ids (the same reused-not-inferred technique
  // Batch 8's validator used) — never inferred from the displayed evidence
  // text. Both omitted (as every Practice/Exam call site already does)
  // renders no link anywhere; Evidence never renders pre-submit regardless.
  paragraphIds?: ReadonlySet<string>;
  onStudyParagraph?: (paragraphId: string) => void;
  // RD-01 / AI: extra review content for one question (the AI explanation
  // of a wrong answer), rendered right after its Evidence block. Omitted
  // everywhere except historical Review.
  renderReviewExtra?: (question: ReadingQuestion) => React.ReactNode;
};

type LearningReviewData = {
  questionFocus?: {
    en?: string;
    vi?: string;
  };
  reason?: {
    en?: string;
    vi?: string;
  };
  answerLogic?: {
    label?: string;
    explanation?: string;
  };
  readingTakeaway?: {
    en?: string;
    vi?: string;
  };
  keywordBridge?: {
    questionSide: string;
    passageSide: string;
  }[];
  trapInsight?: {
    name?: string;
    explanationEn?: string;
    explanationVi?: string;
  };
  whatFooledYou?: {
    en?: string;
    vi?: string;
  };
};

export function QuestionGroupRenderer({
  group,
  questions,
  answers,
  submitted,
  activeQuestionId,
  activeEvidence,
  onAnswerChange,
  onToggleEvidence,
  annotations,
  selectedAnnotationId = null,
  onSelectAnnotation,
  showQuestionTypeGuidance,
  languageHelp,
  isPassageAssistModeActive,
  manualLexicon,
  historicalResults,
  paragraphIds,
  onStudyParagraph,
  renderReviewExtra,
}: QuestionGroupRendererProps) {
  const groupQuestions = group.questionIds
    .map((questionId) => questions.find((question) => question.id === questionId))
    .filter(Boolean) as ReadingQuestion[];

  // Single per-question resolution point for both correctness and the
  // displayed answer key — historical result wins when supplied (see
  // lib/reading/answerHistoricalResolution.ts for why), otherwise falls
  // back to the existing live comparison unchanged from Batch 2.
  function resolveQuestionAnswerResult(
    question: ReadingQuestion,
    userAnswer: string,
  ): ReadingHistoricalAnswerResult {
    const historical = historicalResults?.[question.id];

    if (historical) return historical;

    return {
      isCorrect: areReadingAnswersEquivalent(userAnswer, question.correctAnswer),
      correctAnswerDisplay: question.correctAnswer,
    };
  }

  function getGroupOptions() {
    return group.options ?? [];
  }

  // Question Help progressive disclosure (UX calibration pass). One local,
  // unpersisted toggle per group instance (QuestionPanel mounts one
  // QuestionGroupRenderer per group, keyed by group.id, so this state is
  // already naturally per-group and independent across groups, and no
  // accordion auto-close). Gates BOTH Question-Type Guidance and Question
  // Language Help behind the same control: Guidance is authored per
  // question TYPE (see lib/reading/questionTypeGuidance.ts), not per
  // lesson, so it exists for every group whenever the outer mode gate
  // (showQuestionTypeGuidance) allows it at all — that flag alone is
  // therefore also correct as the toggle's own visibility gate, with no
  // separate "does this group have content" check needed. Reload/resume
  // must never restore this open — same reset-on-mount category as
  // expandedGistIds/isAssistModeActive in ReadingExamPage.tsx, not attempt
  // data.
  const [isHintPanelOpen, setIsHintPanelOpen] = useState(false);

  // RD-08: coordinated with the passage-side "Show/Hide Hint Locations"
  // toggle (isPassageAssistModeActive), without lifting this state or
  // simulating a click on the toggle below. Each ON/OFF TRANSITION of the
  // passage flag forces every group's panel to match it; in between
  // transitions, the local toggle (setIsHintPanelOpen via
  // renderHintPanelToggle) is free to diverge per group, so a learner can
  // manually collapse one group while global stays ON and it stays
  // collapsed until the next global transition overrides it again — never
  // persisted, and never touching gatedLanguageHelp's wallet inputs below
  // (isRevealed/canAfford/cost are computed from assistUsage upstream in
  // ReadingExamPage regardless of this sync; it only ever changes whether
  // that already-computed data gets rendered here at all).
  //
  // Adjusted during render, not inside a useEffect — the React-documented
  // "adjust state when a prop changes" pattern (comparing against a
  // mirrored previous-prop state and calling setState conditionally in
  // the render body) rather than an effect, so this stays a single
  // synchronous render instead of an extra commit-then-effect-then-
  // re-render pass for every global transition.
  const [lastSyncedAssistModeActive, setLastSyncedAssistModeActive] = useState(
    isPassageAssistModeActive,
  );

  if (
    isPassageAssistModeActive !== undefined &&
    isPassageAssistModeActive !== lastSyncedAssistModeActive
  ) {
    setLastSyncedAssistModeActive(isPassageAssistModeActive);
    setIsHintPanelOpen(isPassageAssistModeActive);
  }

  const gatedShowQuestionTypeGuidance = isHintPanelOpen && showQuestionTypeGuidance;
  // Omitting languageHelp entirely (not just hiding it visually) reuses the
  // exact mechanism that already hides Language Help in pre-submit Strict
  // Exam — every call site already treats "no languageHelp prop" as
  // "render no Language Help affordances here" (see QuestionAnnotationText
  // and each question-type leaf component), so collapsing the panel needs
  // no further plumbing through any of them.
  const gatedLanguageHelp = isHintPanelOpen ? languageHelp : undefined;

  function renderHintPanelToggle() {
    if (!showQuestionTypeGuidance) return null;

    // Review (submitted) gets its own copy so the free nature reads at a
    // glance — "hints" would faintly imply a cost that doesn't exist here.
    const label = submitted ? "phần hỗ trợ học tập" : "gợi ý";

    return (
      <button
        type="button"
        className={styles.hintPanelToggle}
        onClick={() => setIsHintPanelOpen((current) => !current)}
        aria-expanded={isHintPanelOpen}
      >
        {isHintPanelOpen ? `▲ Ẩn ${label}` : `💡 Hiện ${label}`}
      </button>
    );
  }

  // Question Language Help (V1) — the bundle action for this group's
  // shared GROUP_OPTION pool (Matching Headings' headings, Multiple
  // Selection's shared options, Matching Features/Matching Sentence
  // Endings' candidate prose). Renders nothing when the pool has no
  // authored members at all (Matching Information's options are bare
  // paragraph letters — no Language Help is ever authored for them, so
  // this naturally no-ops there without a separate type check), when the
  // pool has fewer than 3 members (no bundle ceiling, section 16), or when
  // the hint panel is collapsed (gatedLanguageHelp is undefined).
  function renderGroupOptionBundleTrigger() {
    const bundle = gatedLanguageHelp?.bundlesByPoolId?.get(
      getGroupOptionPoolId(group.id),
    );

    if (!bundle) return null;

    return <QuestionLanguageHelpBundleTrigger {...bundle} />;
  }

  const [openAnalysisIds, setOpenAnalysisIds] = useState<Record<number, boolean>>(
  {},
);





function toggleAnalysis(questionId: number) {
  setOpenAnalysisIds((current) => ({
    ...current,
    [questionId]: !current[questionId],
  }));
}

function scrollToElementById(elementId: string, block: ScrollLogicalPosition = "center") {
  window.setTimeout(() => {
    const target = document.getElementById(elementId);

    if (!target) {
      console.warn("Cannot find scroll target:", elementId);
      return;
    }

    target.scrollIntoView({
      behavior: "smooth",
      block,
    });
  }, 160);
}

function scrollToLearningReview(questionId: number) {
  scrollToElementById(`learning-review-content-${questionId}`, "nearest");
}

function scrollToMoreAnalysis(questionId: number) {
  scrollToElementById(`learning-analysis-content-${questionId}`, "nearest");
}

function scrollToQuestionAfterReview(questionId: number) {
  window.setTimeout(() => {
    const target =
      document.getElementById(`question-${questionId}`) ??
      document.querySelector(`[data-question-id="${questionId}"]`);

    if (!target) {
      console.warn("Cannot find question card:", questionId);
      return;
    }

    target.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });

    target.removeAttribute("data-return-focus");

    window.setTimeout(() => {
      target.setAttribute("data-return-focus", String(Date.now()));
    }, 80);

    window.setTimeout(() => {
      target.removeAttribute("data-return-focus");
    }, 2400);
  }, 180);
}

function closeLearningReview(
  questionId: number,
  evidenceForSearch: string,
  isEvidenceActive: boolean,
) {
  if (isEvidenceActive) {
    onToggleEvidence(evidenceForSearch, questionId);
  }

  setOpenAnalysisIds((current) => ({
    ...current,
    [questionId]: false,
  }));

  scrollToQuestionAfterReview(questionId);
}



function getLearningReviewData(question: ReadingQuestion) {
  return question as ReadingQuestion & {
    learningReview?: LearningReviewData;
  };
}

function getAnswerLogicLabel(question: ReadingQuestion) {
  const correctAnswer = question.correctAnswer.trim().toUpperCase();

  if (correctAnswer === "TRUE") {
    return "TRUE = supported by the passage";
  }

  if (correctAnswer === "FALSE") {
    return "FALSE = contradicted by the passage";
  }

  if (correctAnswer === "NOT GIVEN") {
    return "NOT GIVEN = not confirmed or denied";
  }

  return `${question.correctAnswer} = correct answer`;
}

function getFallbackTakeaway(question: ReadingQuestion) {
  const evidenceText = `${question.displayEvidence ?? ""} ${question.evidence ?? ""}`.toLowerCase();
  const questionText = question.questionText.toLowerCase();

  if (evidenceText.includes("only") || questionText.includes("other")) {
    return "When the passage uses an absolute word like “only”, check whether the question adds another group or possibility.";
  }

  if (evidenceText.includes("however") || evidenceText.includes("but")) {
    return "Contrast words such as “but” and “however” often change the direction of the answer.";
  }

  return "";
}

    const [openExplanationIds, setOpenExplanationIds] = useState<
    Record<number, boolean>
  >({});

  function toggleExplanation(questionId: number) {
    setOpenExplanationIds((current) => ({
      ...current,
      [questionId]: !current[questionId],
    }));
  }

  function renderGroupHeader() {
    const instructionText = group.answerLimit
      ? `${group.instruction} ${formatAnswerLimitClause(group.answerLimit)}`
      : group.instruction;

    return (
      <>
        <div className={styles.examSectionHeader}>
          <h3>{group.title}</h3>
          <QuestionAnnotationText
            as="p"
            text={instructionText}
            region={{ kind: "instruction", groupId: group.id }}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            languageHelp={gatedLanguageHelp}
            manualLexicon={manualLexicon}
          />
        </div>

        {group.answerRule && (
          <div className={styles.tfngRuleBox}>
            {group.answerRule.map((rule) => (
              <div key={rule.label}>
                <b>{rule.label}</b>
                <span>{rule.meaning}</span>
              </div>
            ))}
          </div>
        )}

        {renderHintPanelToggle()}

        {gatedShowQuestionTypeGuidance && (
          <QuestionTypeGuidanceDisclosure
            questionType={group.questionType}
            groupId={group.id}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
        )}
      </>
    );
  }

  function getFallbackKeywordBridge(question: ReadingQuestion) {
  const evidenceText = `${question.displayEvidence ?? ""} ${question.evidence ?? ""}`.toLowerCase();
  const questionText = question.questionText.toLowerCase();

  const bridge: {
    questionSide: string;
    passageSide: string;
  }[] = [];

  if (questionText.includes("other") && evidenceText.includes("only")) {
    bridge.push({
      questionSide: "other",
      passageSide: "only",
    });
  }

  if (
    questionText.includes("inability to fly") &&
    evidenceText.includes("flightless")
  ) {
    bridge.push({
      questionSide: "inability to fly",
      passageSide: "flightless",
    });
  }

  if (
    questionText.includes("cannot fly") &&
    evidenceText.includes("flightless")
  ) {
    bridge.push({
      questionSide: "cannot fly",
      passageSide: "flightless",
    });
  }

  return bridge;
}

function getFallbackTrapInsight(question: ReadingQuestion) {
  const evidenceText = `${question.displayEvidence ?? ""} ${question.evidence ?? ""}`.toLowerCase();
  const questionText = question.questionText.toLowerCase();

  if (evidenceText.includes("only") || questionText.includes("other")) {
    return {
      name: "Absolute-word trap",
      explanationEn:
        "Words like “only”, “all”, “never” and “always” can completely change the answer because they limit or exclude other possibilities.",
      explanationVi:
        "Những từ như “only”, “all”, “never”, “always” rất quan trọng vì chúng có thể loại trừ các khả năng khác và quyết định đáp án.",
    };
  }

  if (evidenceText.includes("however") || evidenceText.includes("but")) {
    return {
      name: "Contrast trap",
      explanationEn:
        "Contrast words such as “but” and “however” often signal that the direction of the idea is changing.",
      explanationVi:
        "Các từ tương phản như “but” và “however” thường báo hiệu ý trong bài đang đổi hướng.",
    };
  }

  return null;
}

function getFallbackWhatFooledYou(question: ReadingQuestion) {
  const evidenceText = `${question.displayEvidence ?? ""} ${question.evidence ?? ""}`.toLowerCase();
  const questionText = question.questionText.toLowerCase();

  if (questionText.includes("other") && evidenceText.includes("only")) {
    return {
      en:
        "You may have focused on the shared idea of being flightless and missed the word “only”. The key issue is not whether the kākāpō can fly, but whether other parrots share that feature.",
      vi:
        "Bạn có thể đã chú ý vào ý “không bay được” nhưng bỏ sót từ “only”. Vấn đề chính không phải kākāpō có bay được không, mà là có loài vẹt khác cũng có đặc điểm đó hay không.",
    };
  }

  return null;
}

  function renderTextWithBlankTemplate(text: string) {
    const parts = text.split(/(\{\{\d+\}\})/g);

    return parts.map((part, index) => {
      const match = part.match(/\{\{(\d+)\}\}/);

      if (!match) {
        return <span key={`${part}-${index}`}>{part}</span>;
      }

      const questionId = Number(match[1]);
      const question = questions.find((item) => item.id === questionId);

      if (!question) return null;

      // RD-10: pre-submit, this inline blank is the ONLY DOM anchor for
      // this question, so it owns id="question-{id}" (and the active
      // highlight) for the navigator to target. Post-submit,
      // renderCompletionQuestion's own review card (rendered separately,
      // further down the same group) owns that same id instead — never
      // both at once, so getElementById stays unambiguous and the current
      // post-submit layout (both blocks visible) is unchanged.
      const isBlankActive = !submitted && activeQuestionId === questionId;

      return (
        <span
          key={`blank-${questionId}`}
          id={!submitted ? `question-${questionId}` : undefined}
          data-question-id={!submitted ? questionId : undefined}
          className={
            isBlankActive
              ? `${styles.inlineBlankWrap} ${styles.questionCardActivePlain}`
              : styles.inlineBlankWrap
          }
        >
          <span className={styles.examQuestionNumber}>
            {question.questionNumber}.
          </span>

          <input
  className={styles.inlineTextInput}
  value={answers[questionId] ?? ""}
  disabled={submitted}
  onChange={(event) => onAnswerChange(questionId, event.target.value)}
/>

          {/* Pre-submit only. Once submitted, renderCompletionQuestion's own
              review-card region already carries this exact question's stem
              (with its own languageHelp trigger) below — rendering this one
              too would duplicate the same QUESTION_STEM target's Language
              Help affordance on the same page. */}
          {!submitted && (
            <QuestionAnnotationText
              text=""
              region={{ kind: "stem", questionId }}
              annotations={annotations}
              selectedAnnotationId={selectedAnnotationId}
              onSelectAnnotation={onSelectAnnotation}
              languageHelp={gatedLanguageHelp}
              manualLexicon={manualLexicon}
            />
          )}
        </span>
      );
    });
  }

function renderReviewBox(question: ReadingQuestion, userAnswer: string) {
  // Batch 8: the learner-facing contract is displayEvidence -> evidenceText
  // -> evidence, not displayEvidence -> evidence. Some lessons (Urban
  // Farming/Urban Noise/Expertise) put a paragraph-locator token in
  // `evidence` and the real quote in `evidenceText`; skipping straight from
  // `displayEvidence` to `evidence` leaked that token ("expertise-p3" etc.)
  // into Review. Kakapo's older convention (real prose directly in
  // `evidence`, no `evidenceText`) still falls through correctly, since the
  // legacy `evidence` fallback is preserved as the last resort. This is
  // display-only — `evidenceForSearch` below (passage highlighting) and the
  // raw `question.evidence` value itself (e.g. Matching Headings' paragraph
  // lookup in validateReadingLesson.ts) are unchanged.
  const evidenceForDisplay =
    question.displayEvidence ?? question.evidenceText ?? question.evidence;
  const evidenceForSearch = question.evidenceText ?? question.evidence;

  const reviewData = question.learningReview;

  // Batch 9: unlike reason/answerLogic/readingTakeaway/whatFooledYou below,
  // questionFocus has only ever rendered ONE merged value (en preferred,
  // vi as fallback) — never both lines at once. Preserved exactly as-is;
  // only the capture identity needs to track which language is actually
  // on screen, so a saved selection's field always matches what's really
  // rendered rather than assuming "en" unconditionally.
  const questionFocusField: "questionFocus-en" | "questionFocus-vi" =
    reviewData?.questionFocus?.en ? "questionFocus-en" : "questionFocus-vi";
  const questionFocus =
    reviewData?.questionFocus?.en ?? reviewData?.questionFocus?.vi ?? "";

  const reasonEn = reviewData?.reason?.en ?? "";
  const reasonVi = reviewData?.reason?.vi ?? "";

  const answerLogicEn = reviewData?.answerLogic?.en ?? "";
  const answerLogicVi = reviewData?.answerLogic?.vi ?? "";

  const readingTakeawayEn = reviewData?.readingTakeaway?.en ?? "";
  const readingTakeawayVi = reviewData?.readingTakeaway?.vi ?? "";

  const keywordBridge = reviewData?.keywordBridge ?? [];
  const trapInsight = reviewData?.trapInsight;
  const whatFooledYou = reviewData?.whatFooledYou;
  const optionCheck = reviewData?.optionCheck ?? [];

  const hasMoreAnalysis =
    keywordBridge.length > 0 ||
    Boolean(
      trapInsight?.name ||
        trapInsight?.explanationEn ||
        trapInsight?.explanationVi ||
        trapInsight?.tipEn ||
        trapInsight?.tipVi,
    ) ||
    Boolean(whatFooledYou?.en || whatFooledYou?.vi) ||
    optionCheck.length > 0;

  const trimmedAnswer = userAnswer.trim();
  const isUnanswered = !trimmedAnswer;

  const { isCorrect, correctAnswerDisplay } = resolveQuestionAnswerResult(
    question,
    userAnswer,
  );

  const statusLabel = isUnanswered ? "Bỏ trống" : isCorrect ? "Đúng" : "Sai";
  const statusSymbol = isUnanswered ? "–" : isCorrect ? "✓" : "×";

  const statusClass = isUnanswered
    ? styles.questionReviewStatusBlank
    : isCorrect
      ? styles.questionReviewStatusCorrect
      : styles.questionReviewStatusWrong;

  const isEvidenceActive = activeEvidence?.text === evidenceForSearch;
  const isAnalysisOpen = Boolean(openAnalysisIds[question.id]);

  return (
    <div className={styles.questionReviewCard}>
      <div className={styles.questionReviewTop}>
        <span className={`${styles.questionReviewStatus} ${statusClass}`}>
          <span>{statusSymbol}</span>
          {statusLabel}
        </span>

        <div className={styles.questionReviewAnswers}>
          <span>
            <b>Câu trả lời của bạn</b>
            <em>{trimmedAnswer || "—"}</em>
          </span>

          <span>
            <b>Đúng</b>
            <em>{correctAnswerDisplay}</em>
          </span>
        </div>
      </div>

      <div className={styles.questionReviewActions}>
  {evidenceForSearch && (
    <button
      type="button"
      className={`${styles.showEvidenceButton} ${styles.questionReviewBubbleButton} ${
        isEvidenceActive ? styles.showEvidenceButtonActive : ""
      }`}
onClick={() => {
  onToggleEvidence(evidenceForSearch, question.id);

  if (isEvidenceActive) {
    scrollToQuestionAfterReview(question.id);
  } else {
    scrollToLearningReview(question.id);
  }
}}
    >
      <span className={styles.questionReviewButtonDot} />
      {isEvidenceActive ? "Đã hiện bằng chứng" : "Hiện bằng chứng"}
    </button>
  )}

  {hasMoreAnalysis && (
    <button
      type="button"
      className={`${styles.questionReviewSecondaryButton} ${styles.questionReviewBubbleButton} ${
        isAnalysisOpen ? styles.questionReviewSecondaryButtonActive : ""
      }`}
      onClick={() => {
  const nextIsOpen = !isAnalysisOpen;

  setOpenAnalysisIds((current) => ({
    ...current,
    [question.id]: nextIsOpen,
  }));

  if (nextIsOpen) {
    scrollToMoreAnalysis(question.id);
  } else {
    scrollToQuestionAfterReview(question.id);
  }
}}
      aria-expanded={isAnalysisOpen}
    >
      <span className={styles.questionReviewButtonDot} />
      {isAnalysisOpen ? "Đã mở phân tích" : "Xem thêm phân tích"}
    </button>
  )}

  {(isEvidenceActive || isAnalysisOpen) && (
    <button
      type="button"
      className={`${styles.questionReviewBubbleButton} ${styles.questionReviewCloseBubbleButton}`}
      onClick={() =>
        closeLearningReview(question.id, evidenceForSearch, isEvidenceActive)
      }
      aria-label="Đóng bằng chứng và phân tích"
      title="Đóng bằng chứng và phân tích"
    >
      ×
    </button>
  )}
</div>

      {renderReviewExtra?.(question)}

      {isEvidenceActive && (
  <div
    id={`learning-review-content-${question.id}`}
    className={styles.learningReviewStack}
  >
          {evidenceForDisplay && (
            <section
              className={`${styles.learningReviewBlock} ${styles.learningReviewEvidenceBlock}`}
            >
              <span className={styles.learningReviewKicker}>Bằng chứng</span>
              {/* Batch 7: QUESTION-source, keyed by this question's own id
                  — never QUESTION_STEM, even though evidenceForDisplay can
                  read like passage prose. See QUESTION_EVIDENCE's doc
                  comment in types/learning.types.ts. No languageHelp prop:
                  Evidence has no Question Language Help target on purpose
                  (getLanguageHelpTargetForRegion returns null for this
                  region), so passing gatedLanguageHelp here would be a
                  no-op — omitted rather than threaded for a feature that
                  can never activate. */}
              <QuestionAnnotationText
                as="p"
                text={evidenceForDisplay}
                region={{ kind: "evidence", questionId: question.id }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                manualLexicon={manualLexicon}
              />

              {/* Original Task #2: only ever rendered when question.evidence
                  itself exactly names a real paragraph in this lesson's
                  scope — never inferred from evidenceForDisplay/evidenceText.
                  A question whose evidence is authored as prose (not a
                  paragraph id — e.g. most of Kakapo's questions, see the
                  Batch 8 audit) correctly gets no link here rather than a
                  guessed one. */}
              {onStudyParagraph && paragraphIds?.has(question.evidence) && (
                <button
                  type="button"
                  className={styles.evidenceStudyParagraphLink}
                  onClick={() => onStudyParagraph(question.evidence)}
                >
                  Học đoạn văn này →
                </button>
              )}
            </section>
          )}


          {questionFocus && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
  <span className={styles.learningReviewKicker}>Trọng tâm câu hỏi</span>
  <QuestionAnnotationText
    as="p"
    text={questionFocus}
    region={{ kind: "analysis", questionId: question.id, field: questionFocusField }}
    annotations={annotations}
    selectedAnnotationId={selectedAnnotationId}
    onSelectAnnotation={onSelectAnnotation}
    manualLexicon={manualLexicon}
  />
</section>
          )}

          {(reasonEn || reasonVi) && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>Lý do</span>
              {reasonEn && (
                <QuestionAnnotationText
                  as="p"
                  text={reasonEn}
                  region={{ kind: "analysis", questionId: question.id, field: "reason-en" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {reasonVi && (
                <QuestionAnnotationText
                  as="p"
                  text={reasonVi}
                  region={{ kind: "analysis", questionId: question.id, field: "reason-vi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
            </section>
          )}

          {(answerLogicEn || answerLogicVi) && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>Logic đáp án</span>
              {answerLogicEn && (
                <QuestionAnnotationText
                  as="p"
                  text={answerLogicEn}
                  region={{ kind: "analysis", questionId: question.id, field: "answerLogic-en" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {answerLogicVi && (
                <QuestionAnnotationText
                  as="p"
                  text={answerLogicVi}
                  region={{ kind: "analysis", questionId: question.id, field: "answerLogic-vi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
            </section>
          )}

          {(readingTakeawayEn || readingTakeawayVi) && (
            <section className={styles.learningReviewTakeaway}>
              <span className={styles.learningReviewKicker}>
                Điều cần ghi nhớ
              </span>
              {readingTakeawayEn && (
                <QuestionAnnotationText
                  as="p"
                  text={readingTakeawayEn}
                  region={{ kind: "analysis", questionId: question.id, field: "readingTakeaway-en" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {readingTakeawayVi && (
                <QuestionAnnotationText
                  as="p"
                  text={readingTakeawayVi}
                  region={{ kind: "analysis", questionId: question.id, field: "readingTakeaway-vi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
            </section>
          )}
        </div>
      )}

      {isAnalysisOpen && hasMoreAnalysis && (
<div
    id={`learning-analysis-content-${question.id}`}
    className={styles.learningReviewMore}
  >
          {keywordBridge.length > 0 && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>
                Câu hỏi ↔ Bài đọc
              </span>

              <div className={styles.keywordBridgeList}>
                {/* Batch 9: itemKey is the pair's own semantic value, never
                    array position/index — see
                    QUESTION_ANALYSIS_KEYWORD_BRIDGE's doc comment in
                    types/learning.types.ts. The two sides are separate
                    selection boundaries (two QuestionAnnotationText calls,
                    two DOM elements), so a drag from one side into the
                    other is rejected the same way any cross-region drag
                    already is — no new logic needed. */}
                {keywordBridge.map((item, index) => {
                  const itemKey = `${item.questionSide}|${item.passageSide}`;

                  return (
                    <div
                      key={`${item.questionSide}-${item.passageSide}-${index}`}
                    >
                      <QuestionAnnotationText
                        text={item.questionSide}
                        region={{
                          kind: "analysis-keyword-bridge",
                          questionId: question.id,
                          itemKey,
                          side: "questionSide",
                        }}
                        annotations={annotations}
                        selectedAnnotationId={selectedAnnotationId}
                        onSelectAnnotation={onSelectAnnotation}
                        manualLexicon={manualLexicon}
                      />
                      <b>→</b>
                      <QuestionAnnotationText
                        text={item.passageSide}
                        region={{
                          kind: "analysis-keyword-bridge",
                          questionId: question.id,
                          itemKey,
                          side: "passageSide",
                        }}
                        annotations={annotations}
                        selectedAnnotationId={selectedAnnotationId}
                        onSelectAnnotation={onSelectAnnotation}
                        manualLexicon={manualLexicon}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {(trapInsight?.name ||
            trapInsight?.explanationEn ||
            trapInsight?.explanationVi ||
            trapInsight?.tipEn ||
            trapInsight?.tipVi) && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>Bẫy cần lưu ý</span>

              {trapInsight.name && (
                <strong>
                  <QuestionAnnotationText
                    text={trapInsight.name}
                    region={{ kind: "analysis", questionId: question.id, field: "trapInsight-name" }}
                    annotations={annotations}
                    selectedAnnotationId={selectedAnnotationId}
                    onSelectAnnotation={onSelectAnnotation}
                    manualLexicon={manualLexicon}
                  />
                </strong>
              )}
              {trapInsight.explanationEn && (
                <QuestionAnnotationText
                  as="p"
                  text={trapInsight.explanationEn}
                  region={{ kind: "analysis", questionId: question.id, field: "trapInsight-explanationEn" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {trapInsight.explanationVi && (
                <QuestionAnnotationText
                  as="p"
                  text={trapInsight.explanationVi}
                  region={{ kind: "analysis", questionId: question.id, field: "trapInsight-explanationVi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {trapInsight.tipEn && (
                <QuestionAnnotationText
                  as="p"
                  text={trapInsight.tipEn}
                  region={{ kind: "analysis", questionId: question.id, field: "trapInsight-tipEn" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {trapInsight.tipVi && (
                <QuestionAnnotationText
                  as="p"
                  text={trapInsight.tipVi}
                  region={{ kind: "analysis", questionId: question.id, field: "trapInsight-tipVi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
            </section>
          )}

          {(whatFooledYou?.en || whatFooledYou?.vi) && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>
                Điều gì có thể đã khiến bạn nhầm?
              </span>

              {whatFooledYou.en && (
                <QuestionAnnotationText
                  as="p"
                  text={whatFooledYou.en}
                  region={{ kind: "analysis", questionId: question.id, field: "whatFooledYou-en" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
              {whatFooledYou.vi && (
                <QuestionAnnotationText
                  as="p"
                  text={whatFooledYou.vi}
                  region={{ kind: "analysis", questionId: question.id, field: "whatFooledYou-vi" }}
                  annotations={annotations}
                  selectedAnnotationId={selectedAnnotationId}
                  onSelectAnnotation={onSelectAnnotation}
                  manualLexicon={manualLexicon}
                />
              )}
            </section>
          )}

          {optionCheck.length > 0 && (
            <section
  className={`${styles.learningReviewBlock} ${styles.learningReviewCoreBlock}`}
>
              <span className={styles.learningReviewKicker}>Phân tích các lựa chọn</span>

              <div className={styles.optionCheckList}>
                {/* Batch 9: optionKey is item.option itself — the SAME
                    natural key this list already used as its own React key
                    (key={item.option}) before this batch — never array
                    position. item.option (the badge/label) stays plain
                    text, unwrapped: only whyTempting/whyNotBest are
                    learner-facing "prose" in the sense the audit scoped. */}
                {optionCheck.map((item) => (
                  <div key={item.option} className={styles.optionCheckItem}>
                    <strong>{item.option}</strong>

                    {item.whyTempting && (
                      <p>
                        <b>Vì sao đáp án này có vẻ hấp dẫn:</b>{" "}
                        <QuestionAnnotationText
                          text={item.whyTempting}
                          region={{
                            kind: "analysis-option-check",
                            questionId: question.id,
                            optionKey: item.option,
                            field: "whyTempting",
                          }}
                          annotations={annotations}
                          selectedAnnotationId={selectedAnnotationId}
                          onSelectAnnotation={onSelectAnnotation}
                          manualLexicon={manualLexicon}
                        />
                      </p>
                    )}

                    <p>
                      <b>Vì sao đây không phải đáp án đúng nhất:</b>{" "}
                      <QuestionAnnotationText
                        text={item.whyNotBest}
                        region={{
                          kind: "analysis-option-check",
                          questionId: question.id,
                          optionKey: item.option,
                          field: "whyNotBest",
                        }}
                        annotations={annotations}
                        selectedAnnotationId={selectedAnnotationId}
                        onSelectAnnotation={onSelectAnnotation}
                        manualLexicon={manualLexicon}
                      />
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

  function getQuestionCardClass(
    question: ReadingQuestion,
    baseClass = styles.questionCard,
  ) {
    const userAnswer = answers[question.id] ?? "";
    const { isCorrect } = resolveQuestionAnswerResult(question, userAnswer);

    let cardClass = baseClass;

    if (submitted) {
      cardClass += isCorrect
        ? ` ${styles.questionCardCorrect}`
        : ` ${styles.questionCardWrong}`;
    }

    if (activeQuestionId === question.id) {
      cardClass += ` ${styles.questionCardActive}`;
    }

    return cardClass;
  }

  function renderCompletionQuestion(question: ReadingQuestion) {
    const userAnswer = answers[question.id] ?? "";

    return (
      <article
        key={question.id}
        
        id={`question-${question.id}`}
        data-question-id={question.id}
        className={getQuestionCardClass(question)}
      >
        <div className={styles.noteCompletionLine}>
          <span className={styles.examQuestionNumber}>
            {question.questionNumber}.
          </span>

          <QuestionAnnotationText
            text={question.questionText.replace("____.", "")}
            region={{ kind: "stem", questionId: question.id }}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            languageHelp={gatedLanguageHelp}
            manualLexicon={manualLexicon}
          />

          <input
            className={styles.inlineTextInput}
            value={userAnswer}
            disabled={submitted}
            onChange={(event) =>
                onAnswerChange(question.id, event.target.value)
            }
            />
        </div>

        {submitted && renderReviewBox(question, userAnswer)}
      </article>
    );
  }

  function renderTFNGLikeGroup() {
    return (
      <section id={group.targetId} className={styles.examQuestionBlock}>
        {renderGroupHeader()}

        <div className={styles.questionList}>
          {groupQuestions.map((question) => (
            <div
              key={question.id}
              id={`question-${question.id}`}
              data-question-id={question.id}
              className={
                activeQuestionId === question.id
                  ? styles.questionCardActivePlain
                  : undefined
              }
            >
              <TFNGQuestion
                id={question.questionNumber}
                questionId={question.id}
                text={question.questionText}
                value={answers[question.id] ?? ""}
                options={question.options ?? []}
                disabled={submitted}
                onChange={(value) => onAnswerChange(question.id, value)}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                languageHelp={gatedLanguageHelp}
                manualLexicon={manualLexicon}
                />

              {submitted &&
                renderReviewBox(question, answers[question.id] ?? "")}
            </div>
          ))}
        </div>
      </section>
    );
  }

  function renderCompletionGroup() {
    return (
      <section id={group.targetId} className={styles.examQuestionBlock}>
        {renderGroupHeader()}

        <div className={styles.questionList}>
          {groupQuestions.map(renderCompletionQuestion)}
        </div>
      </section>
    );
  }

  function renderMultipleChoiceGroup() {
    return (
      <section id={group.targetId} className={styles.examQuestionBlock}>
        {renderGroupHeader()}

        <div className={styles.questionList}>
          {groupQuestions.map((question) => {
            const userAnswer = answers[question.id] ?? "";

            return (
              <div
  key={question.id}
  id={`question-${question.id}`}
  data-question-id={question.id}
  className={getQuestionCardClass(question, "")}
>
                <MultipleChoiceQuestion
  id={question.questionNumber}
  questionId={question.id}
  text={question.questionText}
  options={question.options ?? []}
  value={userAnswer}
  disabled={submitted}
  onChange={(value) => onAnswerChange(question.id, value)}
  annotations={annotations}
  selectedAnnotationId={selectedAnnotationId}
  onSelectAnnotation={onSelectAnnotation}
  languageHelp={gatedLanguageHelp}
  manualLexicon={manualLexicon}
/>

                {submitted && renderReviewBox(question, userAnswer)}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  function renderSummaryCompletionGroup() {
    return (
      <section id={group.targetId} className={styles.examQuestionBlock}>
        {renderGroupHeader()}

        <div className={styles.summaryBox}>
          <p>
            {/* Batch 9: group-owned lead-in prose — never any one question's,
                since one group can have several blanks/questions. Rendered
                everywhere renderSummaryCompletionGroup already was (pre- and
                post-submit); Manual Lexicon capture stays gated the same way
                every other region already is — manualLexicon is undefined on
                every Practice/Exam call site, so no marks/capture appear
                there regardless of this always rendering. */}
            {group.summary?.textBefore && (
              <QuestionAnnotationText
                text={group.summary.textBefore}
                region={{ kind: "summary-text-before", groupId: group.id }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                manualLexicon={manualLexicon}
              />
            )}

            {group.summary?.blanks.map((blank) => (
              <span key={blank.questionId}>
                {renderTextWithBlankTemplate(`{{${blank.questionId}}}`)}
                {/* Batch 9: owned by this blank's own questionId, not the
                    group — see SUMMARY_BLANK_TEXT_AFTER's doc comment. */}
                {blank.textAfter && (
                  <QuestionAnnotationText
                    text={blank.textAfter}
                    region={{
                      kind: "summary-blank-text-after",
                      questionId: blank.questionId,
                    }}
                    annotations={annotations}
                    selectedAnnotationId={selectedAnnotationId}
                    onSelectAnnotation={onSelectAnnotation}
                    manualLexicon={manualLexicon}
                  />
                )}
              </span>
            ))}
          </p>
        </div>

        {submitted && (
          <div className={styles.questionList}>
            {groupQuestions.map(renderCompletionQuestion)}
          </div>
        )}
      </section>
    );
  }

  function renderTableCompletionGroup() {
    return (
      <section id={group.targetId} className={styles.examQuestionBlock}>
        {renderGroupHeader()}

        <div className={styles.tableCompletionWrap}>
          <table className={styles.tableCompletion}>
            <thead>
              <tr>
                {group.table?.columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {group.table?.rows.map((row, rowIndex) => (
                <tr key={`table-row-${rowIndex}`}>
                  {row.cells.map((cell, cellIndex) => (
                    <td key={`${rowIndex}-${cellIndex}`}>
                      {renderTextWithBlankTemplate(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {submitted && (
          <div className={styles.questionList}>
            {groupQuestions.map(renderCompletionQuestion)}
          </div>
        )}
      </section>
    );
  }

  function renderMatchingHeadingsGroup() {
    const headingItems =
      group.items?.map((item) => ({
        id: item.questionId,
        paragraph: item.label,
      })) ?? [];

    return (
      <div id={group.targetId}>
        <MatchingHeadingsQuestion
  title={group.title}
  instruction={group.instruction}
  groupId={group.id}
  headings={getGroupOptions()}
  items={headingItems}
  answers={answers}
  disabled={submitted}
  onAnswerChange={onAnswerChange}
  annotations={annotations}
  selectedAnnotationId={selectedAnnotationId}
  onSelectAnnotation={onSelectAnnotation}
  languageHelp={gatedLanguageHelp}
  manualLexicon={manualLexicon}
/>

        {renderHintPanelToggle()}

        {gatedShowQuestionTypeGuidance && (
          <QuestionTypeGuidanceDisclosure
            questionType={group.questionType}
            groupId={group.id}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
        )}

        {renderGroupOptionBundleTrigger()}

        {submitted && (
          <div className={styles.questionList}>
            {groupQuestions.map((question) => {
              const userAnswer = answers[question.id] ?? "";

              return (
                <article
                  key={question.id}
                  id={`question-${question.id}`}
                  data-question-id={question.id}
                  className={getQuestionCardClass(question)}
                >
                  <div className={styles.noteCompletionLine}>
                    <span className={styles.examQuestionNumber}>
                      {question.questionNumber}.
                    </span>

                    <span>{question.questionText}</span>
                  </div>

                  {renderReviewBox(question, userAnswer)}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function handleMultipleSelectionToggle(value: string) {
    const currentValues = group.questionIds
      .map((questionId) => answers[questionId])
      .filter(Boolean);

    const isAlreadySelected = currentValues.includes(value);

    let nextValues: string[];

    if (isAlreadySelected) {
      nextValues = currentValues.filter((item) => item !== value);
    } else {
      if (currentValues.length >= group.questionIds.length) return;
      nextValues = [...currentValues, value];
    }

    group.questionIds.forEach((questionId, index) => {
      onAnswerChange(questionId, nextValues[index] ?? "");
    });
  }

  function renderMultipleSelectionGroup() {
    const selectedValues = group.questionIds
      .map((questionId) => answers[questionId])
      .filter(Boolean);

    return (
      <div id={group.targetId}>
        <MultipleSelectionQuestion
  title={group.title}
  instruction={group.instruction}
  groupId={group.id}
  options={getGroupOptions()}
  selectedValues={selectedValues}
  maxChoices={group.questionIds.length}
  questionIds={group.questionIds}
  disabled={submitted}
  onToggle={handleMultipleSelectionToggle}
  annotations={annotations}
  selectedAnnotationId={selectedAnnotationId}
  onSelectAnnotation={onSelectAnnotation}
  languageHelp={gatedLanguageHelp}
  manualLexicon={manualLexicon}
/>

        {renderHintPanelToggle()}

        {gatedShowQuestionTypeGuidance && (
          <QuestionTypeGuidanceDisclosure
            questionType={group.questionType}
            groupId={group.id}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
        )}

        {renderGroupOptionBundleTrigger()}

        {submitted && (
          <div className={styles.questionList}>
            {groupQuestions.map((question) => {
              const userAnswer = answers[question.id] ?? "";

              return (
                <article
                  key={question.id}
                  id={`question-${question.id}`}
                  data-question-id={question.id}
                  className={getQuestionCardClass(question)}
                >
                  <div className={styles.noteCompletionLine}>
                    <span className={styles.examQuestionNumber}>
                      {question.questionNumber}.
                    </span>

                    <span>{question.questionText}</span>
                  </div>

                  {renderReviewBox(question, userAnswer)}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function renderMatchingInformationGroup() {
    const matchingInfoItems =
      group.items?.map((item) => ({
        id: item.questionId,
        text: item.label,
      })) ?? [];

    const paragraphLetters = getGroupOptions().map((option) => option.value);

    // Renderer-integrity fix: Matching Information's options are bare
    // paragraph references ("Paragraph A") — redundant with the letter
    // itself, so no candidate list renders and its output stays
    // byte-identical to before this fix. Matching Features and Matching
    // Sentence Endings share this same renderer, but their options are
    // real, learner-readable prose (feature group names / candidate
    // sentence endings) that was previously authored but never displayed
    // — group.options was reduced to paragraphLetters (just .value) before
    // reaching the renderer, and .label was silently dropped. This is the
    // one place that already switches on group.questionType, so it stays
    // the one place deciding which types get the extra list.
    const candidateListTitle =
      group.questionType === "MATCHING_SENTENCE_ENDINGS"
        ? "Phần kết câu"
        : group.questionType === "MATCHING_FEATURES"
          ? "Đặc điểm"
          : undefined;

    return (
      <div id={group.targetId}>
        <MatchingInformationQuestion
  title={group.title}
  instruction={group.instruction}
  groupId={group.id}
  paragraphLetters={paragraphLetters}
  items={matchingInfoItems}
  answers={answers}
  disabled={submitted}
  onAnswerChange={onAnswerChange}
  annotations={annotations}
  selectedAnnotationId={selectedAnnotationId}
  onSelectAnnotation={onSelectAnnotation}
  candidateOptions={candidateListTitle ? getGroupOptions() : undefined}
  candidateListTitle={candidateListTitle}
  languageHelp={gatedLanguageHelp}
  manualLexicon={manualLexicon}
/>

        {renderHintPanelToggle()}

        {gatedShowQuestionTypeGuidance && (
          <QuestionTypeGuidanceDisclosure
            questionType={group.questionType}
            groupId={group.id}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
        )}

        {renderGroupOptionBundleTrigger()}

        {submitted && (
          <div className={styles.questionList}>
            {groupQuestions.map((question) => {
              const userAnswer = answers[question.id] ?? "";

              return (
                <article
                  key={question.id}
                  id={`question-${question.id}`}
                  data-question-id={question.id}
                  className={getQuestionCardClass(question)}
                >
                  <div className={styles.noteCompletionLine}>
                    <span className={styles.examQuestionNumber}>
                      {question.questionNumber}.
                    </span>

                    <span>{question.questionText}</span>
                  </div>

                  {renderReviewBox(question, userAnswer)}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function renderFlowChartCompletionGroup() {
  return (
    <section id={group.targetId} className={styles.examQuestionBlock}>
      {renderGroupHeader()}

      <div className={styles.flowChartBox}>
        {group.table?.rows.map((row, rowIndex) => (
          <div key={`flow-row-${rowIndex}`} className={styles.flowChartStep}>
            <div className={styles.flowChartStepNumber}>{rowIndex + 1}</div>

            <div className={styles.flowChartStepContent}>
              {row.cells.map((cell, cellIndex) => (
                <p key={`${rowIndex}-${cellIndex}`}>
                  {renderTextWithBlankTemplate(cell)}
                </p>
              ))}
            </div>

            {rowIndex < (group.table?.rows.length ?? 0) - 1 && (
              <div className={styles.flowChartArrow}>↓</div>
            )}
          </div>
        ))}
      </div>

      {submitted && (
        <div className={styles.questionList}>
          {groupQuestions.map(renderCompletionQuestion)}
        </div>
      )}
    </section>
  );
}

function renderDiagramLabelingGroup() {
  return (
    <section id={group.targetId} className={styles.examQuestionBlock}>
      {renderGroupHeader()}

      <div className={styles.diagramLabelBox}>
        <div className={styles.diagramBirdCard}>
          <div className={styles.diagramBirdEmoji}>🦜</div>
          <p className={styles.diagramBirdTitle}>Sơ đồ cơ thể chim kākāpō</p>
          <p className={styles.diagramBirdHint}>
            Sơ đồ minh hoạ sẽ được bổ sung sau.
          </p>
        </div>

        <div className={styles.diagramLabelList}>
          {groupQuestions.map((question) => (
            <label
              key={question.id}
              id={`question-${question.id}`}
              data-question-id={question.id}
              className={getQuestionCardClass(question, styles.diagramLabelItem)}
            >
              <span className={styles.examQuestionNumber}>
                {question.questionNumber}.
              </span>

              <QuestionAnnotationText
                text={question.questionText}
                region={{ kind: "stem", questionId: question.id }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                languageHelp={gatedLanguageHelp}
                manualLexicon={manualLexicon}
              />

              <input
  className={styles.inlineTextInput}
  value={answers[question.id] ?? ""}
  disabled={submitted}
  onChange={(event) =>
    onAnswerChange(question.id, event.target.value)
  }
/>
            </label>
          ))}
        </div>
      </div>

      {submitted && (
        <div className={styles.questionList}>
          {groupQuestions.map(renderCompletionQuestion)}
        </div>
      )}
    </section>
  );
}

  switch (group.questionType) {
    case "TRUE_FALSE_NOT_GIVEN":
    case "YES_NO_NOT_GIVEN":
      return renderTFNGLikeGroup();

case "SENTENCE_COMPLETION":
case "NOTE_COMPLETION":
case "SHORT_ANSWER":
  return renderCompletionGroup();

    case "MULTIPLE_CHOICE":
      return renderMultipleChoiceGroup();

    case "SUMMARY_COMPLETION":
      return renderSummaryCompletionGroup();

case "TABLE_COMPLETION":
  return renderTableCompletionGroup();

case "FLOW_CHART_COMPLETION":
  return renderFlowChartCompletionGroup();

    case "MATCHING_HEADINGS":
      return renderMatchingHeadingsGroup();

    case "MULTIPLE_SELECTION":
      return renderMultipleSelectionGroup();

case "MATCHING_INFORMATION":
case "MATCHING_FEATURES":
case "MATCHING_SENTENCE_ENDINGS":
  return renderMatchingInformationGroup();

    case "DIAGRAM_LABELING":
  return renderDiagramLabelingGroup();

    default:
      return (
        <section id={group.targetId} className={styles.examQuestionBlock}>
          {renderGroupHeader()}
          <p>Loại câu hỏi chưa được hỗ trợ: {group.questionType}</p>
        </section>
      );
  }
}