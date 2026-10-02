import type { SpeakingMockTestResource, SpeakingQuestionResource } from "../speaking.schema";

/**
 * AI-05 — the AI examiner's script for one mock test: everything the
 * examiner says, in order, built from the test's own content. Pure, so the
 * same test always gives the same script and the same line ids (which is
 * what lets the examiner's voice be cached per line).
 *
 * Only the follow-up questions are generated live; where they may come is
 * fixed here, so one test costs at most FOLLOW_UP_AI_BUDGET AI calls.
 */

export type ExaminerLine =
  | { id: string; part: 0 | 1 | 2 | 3; kind: "say"; text: string }
  | {
      id: string;
      part: 1 | 2 | 3;
      kind: "ask";
      text: string;
      questionKey: string;
      /** Seconds to prepare before speaking (Part 2's minute). */
      preparationSeconds: number | null;
      maxAnswerSeconds: number;
      /**
       * What may follow the answer: an AI follow-up built on what was said,
       * the content's own scripted follow-up (Part 2's rounding-off
       * question), or nothing.
       */
      followUp: "ai" | "scripted" | null;
    };

export type ExaminerAskLine = Extract<ExaminerLine, { kind: "ask" }>;

export const MAX_ANSWER_SECONDS = { 1: 60, 2: 120, 3: 120 } as const;
export const FOLLOW_UP_MAX_ANSWER_SECONDS = { 1: 45, 2: 45, 3: 90 } as const;

/** Part 1: the second question of each topic. Part 3: the first and third. */
const AI_FOLLOW_UP_POSITIONS = { 1: [1], 3: [0, 2] } as const;

export const FOLLOW_UP_KEY_SUFFIX = "~follow-up";

export function followUpKeyFor(questionKey: string): string {
  return `${questionKey}${FOLLOW_UP_KEY_SUFFIX}`;
}

/**
 * What the examiner says while the follow-up is being prepared, so a
 * thinking pause sounds like a person listening rather than silence.
 */
export const EXAMINER_FILLERS: ExaminerLine[] = [
  { id: "filler-1", part: 0, kind: "say", text: "I see." },
  { id: "filler-2", part: 0, kind: "say", text: "Right." },
  { id: "filler-3", part: 0, kind: "say", text: "Okay, thank you." },
];

export function buildExaminerScript(test: SpeakingMockTestResource): ExaminerLine[] {
  const lines: ExaminerLine[] = [
    {
      id: "intro",
      part: 0,
      kind: "say",
      text:
        "Good morning. My name is Owl, and I'll be your examiner today. " +
        "First, I'd like to ask you some questions about yourself. Then I'll give you a topic to talk about, " +
        "and finally we'll discuss some more general questions. Let's begin.",
    },
  ];

  test.part1Topics.forEach((topic, topicIndex) => {
    lines.push({
      id: `p1-topic-${topicIndex + 1}`,
      part: 1,
      kind: "say",
      text: topicIndex === 0 ? `Let's talk about ${topicPhrase(topic.title)}.` : `Now let's move on to ${topicPhrase(topic.title)}.`,
    });
    topic.questions.forEach((question, index) => {
      lines.push(ask(1, question, (AI_FOLLOW_UP_POSITIONS[1] as readonly number[]).includes(index) ? "ai" : null));
    });
  });

  const cueCard = test.part2Topic.questions[0];
  if (cueCard) {
    lines.push({
      id: "p2-intro",
      part: 2,
      kind: "say",
      text:
        "Thank you. Now I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. " +
        "Before you talk, you'll have one minute to think about what you're going to say. You can make some notes if you wish. " +
        "Here is your topic.",
    });
    lines.push(ask(2, cueCard, cueCard.followUpQuestions.length > 0 ? "scripted" : null));
  }

  lines.push({
    id: "p3-intro",
    part: 3,
    kind: "say",
    text: `Thank you. We've been talking about ${topicPhrase(test.part2Topic.title)}, and I'd like to discuss with you some more general questions related to this.`,
  });
  test.part3Topic.questions.forEach((question, index) => {
    lines.push(ask(3, question, (AI_FOLLOW_UP_POSITIONS[3] as readonly number[]).includes(index) ? "ai" : null));
  });

  lines.push({ id: "end", part: 0, kind: "say", text: "Thank you. That is the end of the speaking test." });
  return lines;
}

function ask(part: 1 | 2 | 3, question: SpeakingQuestionResource, followUp: ExaminerAskLine["followUp"]): ExaminerAskLine {
  return {
    id: question.key,
    part,
    kind: "ask",
    text: part === 2 ? cueCardSpeech(question) : question.questionText,
    questionKey: question.key,
    preparationSeconds: part === 2 ? (question.preparationSeconds ?? 60) : null,
    maxAnswerSeconds: MAX_ANSWER_SECONDS[part],
    followUp,
  };
}

/** What the examiner reads out for a cue card — the card itself is also shown. */
function cueCardSpeech(question: SpeakingQuestionResource): string {
  const points = question.cueCardPoints.map((point) => point.replace(/[.?!]+$/, ""));
  const closing = question.cueCardClosing ? ` ${question.cueCardClosing.replace(/[.?!]*$/, ".")}` : "";
  return `${question.questionText.replace(/[.?!]*$/, ".")} You should say: ${points.join("; ")}.${closing}`;
}

// How an examiner introduces a one-word Part 1 topic. Anything not listed is
// said as it is, lower-cased ("food", "shopping").
const TOPIC_ARTICLES: Record<string, string> = {
  family: "your family",
  friends: "your friends",
  hobbies: "your hobbies",
  home: "your home",
  hometown: "your hometown",
  study: "your studies",
  work: "your work",
  weather: "the weather",
};

/** "Hometown" → "your hometown"; "An app you use every day" → "an app you use every day". */
function topicPhrase(title: string): string {
  const phrase = title.trim().replace(/[.?!]+$/, "");
  const lower = phrase.toLowerCase();
  if (TOPIC_ARTICLES[lower]) return TOPIC_ARTICLES[lower];
  return phrase.charAt(0).toLowerCase() + phrase.slice(1);
}
