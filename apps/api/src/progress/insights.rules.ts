/**
 * PROG-03 — the learner's mistake profile: which question types they get
 * wrong, which True/False/Not Given answers they confuse, which language
 * errors keep coming back in their essays, which words they keep
 * mispronouncing — and, from those, what to practise next.
 *
 * Pure and deterministic: no database, no AI. The backlog's rule for this
 * task is "no fake analytics", so nothing is claimed without enough evidence
 * behind it (MIN_ANSWERS_FOR_A_CLAIM, MIN_ESSAYS_FOR_A_CLAIM, …), and every
 * number shown is a count of something the learner actually did.
 */

/** Fewer answers of a question type than this, and the type is not judged. */
export const MIN_ANSWERS_FOR_A_CLAIM = 5;
/** A question type below this accuracy (with enough answers) is a weakness. */
export const WEAK_ACCURACY = 0.6;
/** Writing criteria are compared only across at least this many assessed essays. */
export const MIN_ESSAYS_FOR_A_CLAIM = 2;
/** A language issue or a confusion counts as recurring from this many times. */
export const MIN_REPEATS = 3;

export type ObjectiveAnswer = {
  skill: "READING" | "LISTENING";
  type: string;
  correct: boolean;
  /** For True/False/Not Given and Yes/No/Not Given: the right and the chosen answer. */
  expected?: string;
  chosen?: string;
};

export type AssessedEssay = {
  bands: { task: number | null; coherence: number | null; lexical: number | null; grammar: number | null };
  corrections: { type: string; issue: string; original: string; correction: string }[];
};

export type SpokenSession = {
  bands: { fluency: number | null; lexical: number | null; grammar: number | null } | null;
  /** Every word Azure scored in the session's recordings. */
  words: { word: string; status: "CORRECT" | "NEEDS_IMPROVEMENT" | "INCORRECT" }[];
};

export type TypeAccuracy = { type: string; answered: number; correct: number; accuracy: number; judged: boolean; weak: boolean };
export type Confusion = { expected: string; chosen: string; count: number };
export type RecurringIssue = { issue: string; type: string; count: number; essays: number; example: { original: string; correction: string } };
export type Recommendation =
  | { kind: "question-type"; skill: "READING" | "LISTENING"; type: string; accuracy: number; answered: number }
  | { kind: "confusion"; expected: string; chosen: string; count: number }
  | { kind: "writing-issue"; issue: string; count: number; essays: number }
  | { kind: "writing-criterion"; criterion: WritingCriterion; band: number }
  | { kind: "pronunciation"; words: string[] };

type WritingCriterion = "task" | "coherence" | "lexical" | "grammar";
type SpeakingCriterion = "fluency" | "lexical" | "grammar";

export type MistakeProfile = {
  reading: { answered: number; accuracy: number | null; byType: TypeAccuracy[]; confusions: Confusion[] };
  listening: { answered: number; accuracy: number | null; byType: TypeAccuracy[] };
  writing: {
    essays: number;
    averages: Record<WritingCriterion, number | null>;
    weakest: WritingCriterion | null;
    correctionTypes: { type: string; count: number }[];
    recurringIssues: RecurringIssue[];
  };
  speaking: {
    sessions: number;
    averages: Record<SpeakingCriterion, number | null>;
    weakest: SpeakingCriterion | null;
    wordsScored: number;
    mispronounced: { word: string; count: number }[];
  };
  recommendations: Recommendation[];
};

const CHOICE_TYPES = new Set(["TRUE_FALSE_NOT_GIVEN", "YES_NO_NOT_GIVEN"]);

export function buildMistakeProfile(input: { answers: ObjectiveAnswer[]; essays: AssessedEssay[]; sessions: SpokenSession[] }): MistakeProfile {
  const reading = input.answers.filter((answer) => answer.skill === "READING");
  const listening = input.answers.filter((answer) => answer.skill === "LISTENING");

  const profile: MistakeProfile = {
    reading: { answered: reading.length, accuracy: accuracyOf(reading), byType: byType(reading), confusions: confusionsOf(reading) },
    listening: { answered: listening.length, accuracy: accuracyOf(listening), byType: byType(listening) },
    writing: writingOf(input.essays),
    speaking: speakingOf(input.sessions),
    recommendations: [],
  };
  profile.recommendations = recommend(profile);
  return profile;
}

function accuracyOf(answers: ObjectiveAnswer[]): number | null {
  return answers.length ? round(answers.filter((answer) => answer.correct).length / answers.length) : null;
}

/** Per question type, weakest first among the judged ones. */
function byType(answers: ObjectiveAnswer[]): TypeAccuracy[] {
  const groups = new Map<string, { answered: number; correct: number }>();
  for (const answer of answers) {
    const group = groups.get(answer.type) ?? { answered: 0, correct: 0 };
    group.answered += 1;
    if (answer.correct) group.correct += 1;
    groups.set(answer.type, group);
  }
  return [...groups.entries()]
    .map(([type, group]) => {
      const accuracy = round(group.correct / group.answered);
      const judged = group.answered >= MIN_ANSWERS_FOR_A_CLAIM;
      return { type, ...group, accuracy, judged, weak: judged && accuracy < WEAK_ACCURACY };
    })
    .sort((a, b) => Number(b.judged) - Number(a.judged) || a.accuracy - b.accuracy || b.answered - a.answered);
}

/** Wrong True/False/Not Given answers, as "expected → chosen" pairs, most frequent first. */
function confusionsOf(answers: ObjectiveAnswer[]): Confusion[] {
  const pairs = new Map<string, Confusion>();
  for (const answer of answers) {
    if (answer.correct || !CHOICE_TYPES.has(answer.type) || !answer.expected || !answer.chosen) continue;
    const expected = normaliseChoice(answer.expected);
    const chosen = normaliseChoice(answer.chosen);
    if (!expected || !chosen || expected === chosen) continue;
    const key = `${expected}|${chosen}`;
    const pair = pairs.get(key) ?? { expected, chosen, count: 0 };
    pair.count += 1;
    pairs.set(key, pair);
  }
  return [...pairs.values()].sort((a, b) => b.count - a.count);
}

function normaliseChoice(value: string): string | null {
  const text = value.trim().toUpperCase().replace(/\s+/g, " ");
  if (text === "T" || text === "TRUE") return "TRUE";
  if (text === "F" || text === "FALSE") return "FALSE";
  if (text === "Y" || text === "YES") return "YES";
  if (text === "N" || text === "NO") return "NO";
  if (text === "NG" || text === "NOT GIVEN" || text === "NOTGIVEN") return "NOT GIVEN";
  return null;
}

function writingOf(essays: AssessedEssay[]): MistakeProfile["writing"] {
  const averages: Record<WritingCriterion, number | null> = {
    task: average(essays.map((essay) => essay.bands.task)),
    coherence: average(essays.map((essay) => essay.bands.coherence)),
    lexical: average(essays.map((essay) => essay.bands.lexical)),
    grammar: average(essays.map((essay) => essay.bands.grammar)),
  };

  const typeCounts = new Map<string, number>();
  const issues = new Map<string, RecurringIssue & { essayIds: Set<number> }>();
  essays.forEach((essay, essayIndex) => {
    for (const correction of essay.corrections) {
      typeCounts.set(correction.type, (typeCounts.get(correction.type) ?? 0) + 1);
      const key = normaliseIssue(correction.issue);
      if (!key) continue;
      const entry = issues.get(key) ?? {
        issue: correction.issue.trim(),
        type: correction.type,
        count: 0,
        essays: 0,
        example: { original: correction.original, correction: correction.correction },
        essayIds: new Set<number>(),
      };
      entry.count += 1;
      entry.essayIds.add(essayIndex);
      entry.essays = entry.essayIds.size;
      issues.set(key, entry);
    }
  });

  return {
    essays: essays.length,
    averages,
    weakest: essays.length >= MIN_ESSAYS_FOR_A_CLAIM ? weakestOf(averages) : null,
    correctionTypes: [...typeCounts.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
    // Recurring = across more than one essay, or often within the few there are.
    recurringIssues: [...issues.values()]
      .filter((issue) => issue.essays >= 2 || issue.count >= MIN_REPEATS)
      .sort((a, b) => b.essays - a.essays || b.count - a.count)
      .slice(0, 5)
      .map((entry) => ({ issue: entry.issue, type: entry.type, count: entry.count, essays: entry.essays, example: entry.example })),
  };
}

/** "Subject-verb agreement." and "subject verb agreement" are the same issue. */
function normaliseIssue(issue: string): string {
  return issue
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function speakingOf(sessions: SpokenSession[]): MistakeProfile["speaking"] {
  const assessed = sessions.filter((session) => session.bands);
  const averages: Record<SpeakingCriterion, number | null> = {
    fluency: average(assessed.map((session) => session.bands?.fluency ?? null)),
    lexical: average(assessed.map((session) => session.bands?.lexical ?? null)),
    grammar: average(assessed.map((session) => session.bands?.grammar ?? null)),
  };
  const words = sessions.flatMap((session) => session.words);
  const misses = new Map<string, number>();
  for (const word of words) {
    if (word.status === "CORRECT") continue;
    const key = word.word.toLowerCase().replace(/[^\p{L}']/gu, "");
    if (key.length < 3) continue; // "a", "to": too short to practise on their own
    misses.set(key, (misses.get(key) ?? 0) + 1);
  }
  return {
    sessions: sessions.length,
    averages,
    weakest: assessed.length >= MIN_ESSAYS_FOR_A_CLAIM ? weakestOf(averages) : null,
    wordsScored: words.length,
    mispronounced: [...misses.entries()]
      .filter(([, count]) => count >= 2)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
      .slice(0, 10),
  };
}

/** At most three, one per kind of evidence, strongest evidence first. */
function recommend(profile: MistakeProfile): Recommendation[] {
  const out: Recommendation[] = [];
  const weakReading = profile.reading.byType.find((type) => type.weak);
  const weakListening = profile.listening.byType.find((type) => type.weak);
  const weakTypes = [
    ...(weakReading ? [{ skill: "READING" as const, ...weakReading }] : []),
    ...(weakListening ? [{ skill: "LISTENING" as const, ...weakListening }] : []),
  ].sort((a, b) => a.accuracy - b.accuracy);
  for (const type of weakTypes) out.push({ kind: "question-type", skill: type.skill, type: type.type, accuracy: type.accuracy, answered: type.answered });

  const confusion = profile.reading.confusions[0];
  if (confusion && confusion.count >= MIN_REPEATS) out.push({ kind: "confusion", ...confusion });

  const issue = profile.writing.recurringIssues[0];
  if (issue) out.push({ kind: "writing-issue", issue: issue.issue, count: issue.count, essays: issue.essays });
  else if (profile.writing.weakest && profile.writing.averages[profile.writing.weakest] !== null) {
    out.push({ kind: "writing-criterion", criterion: profile.writing.weakest, band: profile.writing.averages[profile.writing.weakest] as number });
  }

  if (profile.speaking.mispronounced.length >= 3) out.push({ kind: "pronunciation", words: profile.speaking.mispronounced.slice(0, 5).map((entry) => entry.word) });
  return out.slice(0, 3);
}

function weakestOf<K extends string>(averages: Record<K, number | null>): K | null {
  let weakest: K | null = null;
  for (const [key, value] of Object.entries(averages) as [K, number | null][]) {
    if (value === null) continue;
    if (weakest === null || value < (averages[weakest] as number)) weakest = key;
  }
  return weakest;
}

function average(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => typeof value === "number");
  return present.length ? Math.round((present.reduce((sum, value) => sum + value, 0) / present.length) * 10) / 10 : null;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
