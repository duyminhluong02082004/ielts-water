// WRT-05/WRT-06 — objective signals beyond word/paragraph count, and their
// neutral surfacing on the Review screen. Same §6.4 rule as everything else
// in this module: these are facts a learner can check by re-reading their
// own essay ("detected: however, therefore"), never a verdict ("your
// linking words are weak") and never a number that reads as a score.
//
// This is also the one place the spec's `WritingAssessmentService` /
// `RuleBasedAssessmentService` split lives — not a NestJS backend service
// (the server already trusts client-computed values at submit, same as
// Reading's/Listening's own scoring; there is no existing client/server
// split here to invent one for), but a real module boundary: everything a
// rule-based pass can determine is produced by the one function below,
// called from the one place (WritingReviewPage) that shows it. A future AI
// pass swaps what populates this list; the UI and the submit flow do not
// change.

export type WritingSignal = {
  id: string;
  label: string;
};

const TRANSITION_WORDS = [
  "however",
  "therefore",
  "although",
  "moreover",
  "furthermore",
  "in addition",
  "for example",
  "for instance",
  "in contrast",
  "on the other hand",
  "as a result",
  "consequently",
  "in conclusion",
  "overall",
  "nevertheless",
  "similarly",
  "whereas",
  "meanwhile",
  "in particular",
  "despite",
];

export function detectTransitionWords(text: string): string[] {
  const lower = text.toLowerCase();
  return TRANSITION_WORDS.filter((word) => lower.includes(word));
}

// Short, common function words are excluded — "the"/"which"/"about"
// repeating is not a lexical-variety signal worth a learner's attention;
// the point is content words ("technology", "education") that keep
// recurring because a synonym was never reached for.
const STOPWORDS = new Set([
  "about",
  "after",
  "again",
  "their",
  "there",
  "these",
  "those",
  "which",
  "while",
  "would",
  "should",
  "could",
  "because",
  "before",
  "being",
  "between",
  "through",
  "where",
  "other",
  "people",
  "think",
  "believe",
]);

export function detectRepeatedWords(
  text: string,
  options: { minLength?: number; minCount?: number } = {},
): { word: string; count: number }[] {
  const minLength = options.minLength ?? 5;
  const minCount = options.minCount ?? 4;

  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().split(/[^a-z']+/)) {
    if (raw.length < minLength || STOPWORDS.has(raw)) continue;
    counts.set(raw, (counts.get(raw) ?? 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count >= minCount)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count);
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

export type SentenceLengthSignal = {
  averageWords: number;
  veryShortCount: number;
  veryLongCount: number;
};

// Thresholds are descriptive, not a rule ("a sentence under 6 words is
// wrong") — just where "very short" and "very long" stop being a
// judgement call and start being visibly true either way.
const VERY_SHORT_WORDS = 5;
const VERY_LONG_WORDS = 35;

export function detectSentenceLengthSignal(text: string): SentenceLengthSignal {
  const sentences = splitSentences(text);
  const wordCounts = sentences.map((sentence) => sentence.split(/\s+/).filter(Boolean).length);

  return {
    averageWords: wordCounts.length > 0 ? Math.round(wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length) : 0,
    veryShortCount: wordCounts.filter((count) => count > 0 && count <= VERY_SHORT_WORDS).length,
    veryLongCount: wordCounts.filter((count) => count >= VERY_LONG_WORDS).length,
  };
}

/**
 * The full set of objective signals for one essay, as neutral Vietnamese
 * facts ready to display — WRT-06. Every string states what was found, not
 * what it means; a learner reads the fact and draws their own conclusion,
 * same discipline as the word-count/paragraph-count facts already shown.
 */
export function detectWritingSignals(text: string): WritingSignal[] {
  const signals: WritingSignal[] = [];

  const transitions = detectTransitionWords(text);
  signals.push({
    id: "transitions",
    label:
      transitions.length > 0
        ? `Từ nối phát hiện được: ${transitions.join(", ")}.`
        : "Chưa phát hiện từ nối phổ biến nào (however, therefore, although, moreover, …) trong bài.",
  });

  const repeated = detectRepeatedWords(text);
  if (repeated.length > 0) {
    signals.push({
      id: "repeated-words",
      label: `Từ lặp lại nhiều lần: ${repeated
        .slice(0, 5)
        .map((item) => `${item.word} (${item.count} lần)`)
        .join(", ")}.`,
    });
  }

  const sentenceLength = detectSentenceLengthSignal(text);
  if (sentenceLength.averageWords > 0) {
    const parts = [`Độ dài câu trung bình: ${sentenceLength.averageWords} từ.`];
    if (sentenceLength.veryShortCount > 0) {
      parts.push(`${sentenceLength.veryShortCount} câu rất ngắn (≤ ${VERY_SHORT_WORDS} từ).`);
    }
    if (sentenceLength.veryLongCount > 0) {
      parts.push(`${sentenceLength.veryLongCount} câu rất dài (≥ ${VERY_LONG_WORDS} từ).`);
    }
    signals.push({ id: "sentence-length", label: parts.join(" ") });
  }

  return signals;
}
