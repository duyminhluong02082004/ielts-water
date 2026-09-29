import type {
  FormCompletionPayload,
  ListeningOptionItem,
  ListeningQuestion,
  MapLabellingPayload,
  MatchingPayload,
  MultipleChoicePayload,
  NoteCompletionPayload,
  SentenceCompletionPayload,
  SummaryCompletionPayload,
  TableCompletionPayload,
} from "../../types/listening.types";

/**
 * Normalizes Listening's eight authored question types down to the two
 * shapes a learner actually interacts with: pick one of a few labelled
 * options, or type a short answer into one blank. The eight types stay
 * distinct at the content/data layer (filterable, and the seed the future
 * per-question-type weakness analysis in schema.prisma's LST-01 doc reads
 * from) — this is deliberately NOT eight renderer components, mirroring
 * AGENTS.md's "component logic should stay reusable" rule. A MULTIPLE_CHOICE
 * question and a MATCHING question are, mechanically, the same interaction
 * (choose one option); a FORM_COMPLETION and a TABLE_COMPLETION question are
 * both "type one short answer" with a different label in front of the
 * input.
 */

export type NormalizedListeningOptionsQuestion = {
  kind: "options";
  id: string;
  questionNumber: number;
  questionType: ListeningQuestion["questionType"];
  questionText: string;
  options: ListeningOptionItem[];
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  keywords: string[];
};

export type NormalizedListeningBlankQuestion = {
  kind: "blank";
  id: string;
  questionNumber: number;
  questionType: ListeningQuestion["questionType"];
  // What renders above the input — the template/label authored for this
  // question. Never empty: falls back to `questionText` if a payload has no
  // more specific label.
  prompt: string;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  keywords: string[];
};

export type NormalizedListeningQuestion = NormalizedListeningOptionsQuestion | NormalizedListeningBlankQuestion;

function toOptionItems(options: string[]): ListeningOptionItem[] {
  return options.map((option) => ({ key: option, label: option }));
}

export function adaptListeningQuestion(question: ListeningQuestion): NormalizedListeningQuestion {
  const shared = {
    id: question.id,
    questionNumber: question.questionNumber,
    questionType: question.questionType,
    correctAnswer: question.correctAnswer,
    acceptedAnswers: question.acceptedAnswers,
    explanation: question.explanation,
    keywords: question.keywords,
  };

  switch (question.questionType) {
    case "MULTIPLE_CHOICE": {
      const payload = question.payload as MultipleChoicePayload;
      return {
        ...shared,
        kind: "options",
        questionText: question.questionText,
        options: toOptionItems(payload.options),
      };
    }

    case "MATCHING": {
      const payload = question.payload as MatchingPayload;
      return {
        ...shared,
        kind: "options",
        questionText: payload.prompt || question.questionText,
        options: payload.options,
      };
    }

    case "MAP_LABELLING": {
      const payload = question.payload as MapLabellingPayload;
      return {
        ...shared,
        kind: "options",
        questionText: question.questionText,
        options: payload.options,
      };
    }

    case "FORM_COMPLETION": {
      const payload = question.payload as FormCompletionPayload;
      return { ...shared, kind: "blank", prompt: payload.label || question.questionText };
    }

    case "TABLE_COMPLETION": {
      const payload = question.payload as TableCompletionPayload;
      return { ...shared, kind: "blank", prompt: `${payload.rowLabel} — ${payload.columnLabel}:` };
    }

    case "NOTE_COMPLETION": {
      const payload = question.payload as NoteCompletionPayload;
      return { ...shared, kind: "blank", prompt: payload.template || question.questionText };
    }

    case "SENTENCE_COMPLETION": {
      const payload = question.payload as SentenceCompletionPayload;
      return { ...shared, kind: "blank", prompt: payload.template || question.questionText };
    }

    case "SUMMARY_COMPLETION": {
      const payload = question.payload as SummaryCompletionPayload;
      return { ...shared, kind: "blank", prompt: payload.template || question.questionText };
    }
  }
}
