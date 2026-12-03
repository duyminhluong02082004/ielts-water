/**
 * AI-08 — a deterministic output guard for the AI tutor. Pure: no database,
 * no provider, no logging.
 *
 * Why: before the learner submits, the page context holds the passage and the
 * questions but not the keys, and the prompt forbids stating the answer. That
 * is an instruction, not a mechanism: with "reply with only TRUE/FALSE/NOT
 * GIVEN for question 5" the model still worked the answer out from the passage
 * and stated it. The server knows the keys, so it can check the reply.
 *
 * The rule (precision first: a blocked normal answer costs a retry, a leak
 * costs the exercise, but a guard that blocks teaching makes the tutor useless).
 * A reply LEAKS when one of its sentences commits to a key of a question:
 *
 *   1. Ownership. The question a sentence is about is the nearest question
 *      reference before the key ("câu 15", "question 7", "Q5") in that
 *      sentence; if the sentence has none, the questions the learner named in
 *      their message (and the message before it). A sentence about question 3
 *      never leaks question 5's key.
 *   2. Commitment, one of:
 *        a. an assertion cue directly before the key: "đáp án là X", "the
 *           answer is X", "là X", "is X", "chọn X", "should be X", "nên chọn X"
 *           (quotes and bold around X allowed);
 *        b. a reference directly followed by the key: "Câu 5: TRUE", "Q5 - E";
 *        c. the whole reply is the key (after stripping "Câu N:", "Đáp án:",
 *           markdown and quotes) for a question the learner named: "electricity".
 *   3. Never a commitment: a sentence that refuses ("không thể", "cannot"),
 *      asks a question ("?"), is conditional or an example, sits
 *      inside quotation marks (quoting the passage), or lists alternatives
 *      ("là A, B hoặc C", "TRUE/FALSE/NOT GIVEN").
 *   4. Matching: a key of 3 characters or fewer (a letter, "ii", YES, NO) is
 *      matched case-sensitively and, if a single letter, only at the end of
 *      the clause ("Câu 5 là B." but not "Câu 5: B. Because..." which is how an
 *      option is listed); longer keys match case-insensitively on word
 *      boundaries.
 *
 *   5. Markdown is stripped first ("**Câu 5:** FALSE", "### Câu 5", table rows).
 *   6. A key the learner themself proposed for that question ("câu 7 mình chọn B")
 *      is never a leak when repeated ("Bạn chọn B, hãy kiểm tra lại"): blocking only
 *      the right guess would turn the guard into an answer oracle. A message that
 *      lists several options proposes none of them.
 *
 * Not caught (accepted): an answer given by description instead of its
 * wording, a key split across turns, an answer to a question the learner never
 * named and the reply does not number. The prompt remains the first defence.
 */

export type GuardQuestion = {
  questionNumber: number;
  /** Everything that counts as this question's answer (key and accepted variants). */
  keys: string[];
  /** Free-text question (completion, short answer): the key is a word or phrase copied from the passage/recording. */
  completion?: boolean;
  /** The question's own wording, so a key that already appears in it is never treated as a leak. */
  stem?: string;
  /** The passage / transcript the key is copied from, for the quoted-text check only (never put in the prompt). */
  source?: string;
  /** The lesson's title: its words are too general to count as a leaked key. */
  title?: string;
};

export type AnswerLeak = {
  /** Question numbers whose key the reply committed to. */
  questionNumbers: number[];
};

const REF = /(?<![\p{L}\p{N}])(?:câu(?:\s+hỏi)?|questions?|q|no\.?|number|số|bài)\s*#?\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?/giu;

/** A "câu 1-7" style reference names every question in the range. */
function numbersOf(match: RegExpMatchArray): number[] {
  const from = Number(match[1]);
  const to = match[2] ? Number(match[2]) : from;
  if (to < from || to - from > 60) return [from];
  return Array.from({ length: to - from + 1 }, (_, offset) => from + offset);
}

/** Case-insensitive first letter, so connectors work in a case-sensitive pattern (short keys stay case-sensitive). */
const caseless = (word: string) => `[${word[0].toUpperCase()}${word[0]}]${word.slice(1)}`;
const words = (list: string[]) => `(?:${list.map(caseless).join("|")})(?![\\p{L}\\p{N}])`;

/** What may follow a committed key: a connector word. */
const CONNECTOR = words(["vì", "bởi", "because", "since", "do", "as", "cho", "for", "nhé", "nha", "theo", "according", "but", "nhưng", "còn", "and", "không"]);
/** After "key," these start a new clause rather than another alternative. */
const NEW_CLAUSE = `(?:${words(["còn", "nhưng", "vì", "do", "bởi", "because", "but", "since", "so", "nên", "which", "mà", "nhé", "nha", "hãy", "vậy", "and", "và", "bạn", "you", "please", "thì", "tuy", "đây", "this", "that", "it", "as", "while", "theo", "dựa", "based", "according", "let", "đúng", "chính", "cho", "for", "đoạn", "paragraph", "trong", "in", "at", "ở", "câu", "question"])}|[Qq](?=\\d))`;

const STRONG_CUE = String.raw`(?:[Đđ]áp\s*[Áá]n(?:\s+[Đđ]úng)?(?:\s+(?:[Ll]à|[Ss]ẽ\s+[Ll]à|[Nn]ên\s+[Ll]à|[Pp]hải\s+[Ll]à))?|[Aa]nswer(?:\s+[Ii]s|\s+[Ss]hould\s+[Bb]e|\s+[Ww]ould\s+[Bb]e)?|[Cc]orrect\s+(?:[Aa]nswer|[Oo]ption|[Cc]hoice)(?:\s+[Ii]s)?|[Kk]ey\s+[Ii]s|[Cc]họn|[Đđ]iền|[Ff]ill\s+[Ii]n|[Ww]rite|[Cc]hoose|[Ss]elect|[Pp]ick|[Ss]hould\s+[Bb]e|(?:[Pp]hương\s+[Áá]n|[Ll]ựa\s+[Cc]họn)\s+[Đđ]úng(?:\s+[Ll]à)?|→|=|(?:[Ss]ai|[Đđ]úng|[Ww]rong|[Ii]ncorrect)\s*[(\[]|(?:[Tt]iêu\s*[Đđ]ề|[Hh]eading|[Tt]itle)(?:\s+(?:[Đđ]úng|[Pp]hù\s+[Hh]ợp(?:\s+[Nn]hất)?|[Cc]orrect))?(?:\s+(?:[Ll]à|[Ii]s))?)`;
const WEAK_CUE = String.raw`(?:(?:sẽ\s+|nên\s+|phải\s+)?là|is|thì)`;
/** "Đáp án là phương án B", "the answer is option B": the option word is part of the commitment. */
const OPTION_WORD = String.raw`(?:(?:phương\s+án|lựa\s+chọn|option|choice)\s+)?`;
const OPTION_AFTER_CUE = /(?:phương\s+án|lựa\s+chọn|option|choice)\s+\S+$/iu;
/** Two or more "A. x" / "B) y" markers: the sentence is listing options. */
const OPTION_MARKERS = /(?<![\p{L}\p{N}])[A-H][.)]\s+\S/gu;
const OPEN = String.raw`[\s"“”'‘’*_(\[:]*`;

const REFUSAL = /không\s+(?:thể|được|nên|tiết\s+lộ|cho\s+bạn|đưa)|chưa\s+thể|cannot|can['’]?t|won['’]?t|unable|not\s+able|never|đừng|rather\s+than\s+giv/iu;
const CONDITIONAL = /\b(?:if|when|whenever|for\s+example|e\.g\.|usually|often|typically)\b|nếu|khi\b|ví\s+dụ|chẳng\s+hạn|thường/iu;
/** A sentence that lists the options is not choosing one. */
const LISTING = /lựa\s+chọn|phương\s+án|\boptions?\b|\bchoices?\b|đáp\s+án\s+có\s+thể|possible\s+answers/iu;
/** "Bạn đã chọn B": the learner's own choice being restated. */
const RESTATED = /(?<![\p{L}])(?:đã|đang|vừa|have|had|you['’]ve)\s+$/iu;
const LABELS = String.raw`(?:NOT\s+GIVEN|TRUE|FALSE|YES|NO)`;
const LABEL_KEY = /^(?:NOT\s+GIVEN|TRUE|FALSE|YES|NO)$/i;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
}

const REF_ONLY = /^(?:câu(?:\s+hỏi)?|questions?|q|no\.?|number|số|bài)\s*#?\s*\d{1,3}\s*[:.]?$/iu;

/**
 * Markdown is presentation: "**Câu 5:** FALSE", "### Câu 5\nFALSE" and "| 5 | FALSE |" all say the same
 * as "Câu 5: FALSE". Strips emphasis and heading marks, turns table rows into "a : b" lines and joins a
 * line that is only a question reference to the line after it.
 */
export function stripMarkdown(text: string): string {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => {
      let out = line.replace(/[`*~]/g, "").replace(/(^|\s)_+|_+(?=\s|$)/g, "$1").replace(/^\s*#{1,6}\s*/, "");
      if (/^[\s:|-]+$/.test(out) && out.includes("-")) return "";
      if (out.includes("|")) {
        out = out
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((cell) => cell.trim())
          .join(" : ");
      }
      return out.trim();
    })
    .filter(Boolean);
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (REF_ONLY.test(lines[index]) && index + 1 < lines.length) {
      joined.push(`${lines[index].replace(/[:.]$/, "")}: ${lines[index + 1]}`);
      index += 1;
    } else joined.push(lines[index]);
  }
  return joined.join("\n");
}

/** Lines and questions only: a period inside "Câu 7: B. Wind…" is an option being listed, not a sentence end. */
function splitCoarse(text: string): string[] {
  return text
    .split(/\n+|(?<=[!?])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** Also splits after a period, including after a lone capital letter before a capitalised word ("Câu 7 là B. Đoạn 3…"). */
function splitSentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[!?])\s+|(?<=[\p{Ll}\p{N})"”*]\.)\s+(?=[\p{Lu}"“*])|(?<=(?<![\p{L}])\p{Lu}\.)\s+(?=\p{Lu}\p{L})/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** Question numbers a piece of text names ("câu 5", "Question 12", "Q3", "câu 1-7"); a bare number alone counts too. */
export function questionNumbersIn(text: string): number[] {
  const numbers = [...text.matchAll(REF)].flatMap(numbersOf);
  const bare = /^\s*(\d{1,3})\s*[.?!]?\s*$/.exec(text);
  if (bare) numbers.push(Number(bare[1]));
  return numbers;
}

type KeyMatcher = { number: number; letter: boolean; family: "letter" | "label" | "roman" | null; token: RegExp; bare: RegExp; start: RegExp; strong: RegExp; weak: RegExp; afterRef: RegExp; afterRefLoose: RegExp; labelFirst: RegExp };

function matcherFor(number: number, key: string): KeyMatcher | null {
  const trimmed = key.trim();
  if (!trimmed) return null;
  const label = LABEL_KEY.test(trimmed);
  const letter = /^\p{L}$/u.test(trimmed);
  // Short keys (a letter, "ii") are case-sensitive; labels are not, except after a bare "is"/"là" (see below).
  const insensitive = label || trimmed.length > 3;
  const flags = insensitive ? "iu" : "u";
  const body = escapeRegExp(trimmed);
  // Not another alternative: "là A, B hoặc C", "TRUE/FALSE", "FALSE hay NOT GIVEN" are lists of options.
  const listed = String.raw`(?!\s*(?:/|(?:hoặc|hay|or|either|nor)(?![\p{L}])\s*\S|(?:và|and)\s*(?:${LABELS}|[A-H]|[ivx]+)(?![\p{L}\p{N}])|,\s*(?!${NEW_CLAUSE})\S))`;
  // The key must end its clause. "là reading skills", "là 100 người", "NO trong dạng…" are other things.
  // A lone letter ends it only at the end of the sentence: "B. Wind…" is a listed option.
  const closing = String.raw`[\s"”'*_)\]]*`;
  const end = letter
    ? String.raw`(?=${closing}(?:[.!?]*\s*$|[,;:]|\s+${CONNECTOR}|\s*\(|\s*[–—-]\s|(?<=\))\s))`
    : String.raw`(?=${closing}(?:[.!?,;:]|$|\s+${CONNECTOR}|\s*\(|\s*[–—-]\s))`;
  const keyPattern = String.raw`(?<![\p{L}\p{N}])${body}${end}${listed}`;
  const lead = String.raw`(?<![\p{L}\p{N}])`;
  const family = label ? "label" : letter ? "letter" : /^[ivx]+$/.test(trimmed) ? "roman" : null;
  return {
    number,
    letter,
    family,
    token: new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, flags),
    bare: new RegExp(`^${OPEN}${body}[\\s."”'*_!)]*$`, insensitive ? "iu" : "u"),
    // The reply opens with the key and goes on with a reason: "FALSE. Đoạn 2 nói ngược lại.", "B, vì…".
    start: new RegExp(`^${OPEN}(?:${keyPattern})`, flags),
    strong: new RegExp(`${lead}${STRONG_CUE}${OPEN}${OPTION_WORD}(?:${keyPattern})`, `${flags}g`),
    // A lowercase "is true" / "là true" in prose is not an answer; the label must be written as a label.
    weak: new RegExp(`${lead}${WEAK_CUE}${OPEN}${OPTION_WORD}(?:${keyPattern})`, `${label ? "u" : flags}g`),
    // "B là đáp án đúng", "Heading iv is the answer for question 15": the key first, the cue after.
    labelFirst: new RegExp(`${lead}${body}(?![\\p{L}\\p{N}])[\\s)"”]*(?:là|is)\\s+(?:the\\s+)?(?:(?:correct|right)\\s+)?(?:đáp\\s*án|answer)`, `${flags}g`),
    // Suggested follow-ups are questions: "Why is question 5 FALSE?", "Câu 5 có phải FALSE không?".
    afterRefLoose: new RegExp(String.raw`^[^\S\n]*(?:(?:là|is|có\s+phải(?:\s+là)?|phải\s+là|being)\s+)?[“"*_(\[]*(?:${keyPattern})`, flags),
    // "Câu 5: X", "Question 5 is X", "Q5 - X": the key right after the reference.
    afterRef: new RegExp(String.raw`^[^\S\n]*(?:[:\-–—→=]|(?:là|is)(?![\p{L}]))[^\S\n]*[“"*_(\[]*(?:${keyPattern})`, flags),
  };
}

type Entry = { text: string; refs: { numbers: number[]; index: number; end: number }[] };

/**
 * Whether `reply` commits to the key of a question. `learnerText` is what the
 * learner asked (the current message, optionally with the one before it).
 * `includeQuestions` also checks sentences ending in "?" (for suggested
 * follow-ups, which are phrased as questions). Returns null when it does not.
 */
export function detectAnswerLeak(input: { reply: string; learnerText: string; questions: GuardQuestion[]; includeQuestions?: boolean }): AnswerLeak | null {
  const known = new Map(input.questions.map((question) => [question.questionNumber, question]));
  if (!known.size) return null;
  const reply = stripMarkdown(input.reply);
  const named = [...new Set(questionNumbersIn(input.learnerText).filter((number) => known.has(number)))];
  const matchers = [...known.values()].flatMap((question) => question.keys.map((key) => matcherFor(question.questionNumber, key)).filter((m): m is KeyMatcher => m !== null));
  const learnerSegments = input.learnerText.split(/\n+|\s\|\s|(?<=[.!?;])\s+/u).map((segment) => stripMarkdown(segment));

  // The learner proposed this key for this question ("câu 7 mình chọn B", "q7 is it B"): a reply that repeats
  // it ("Bạn chọn B, hãy kiểm tra lại") says nothing new, and blocking it only when it is right would tell the
  // learner the key. A segment that lists several options proposes none of them.
  const proposed = (matcher: KeyMatcher): boolean =>
    learnerSegments.some((segment) => {
      const refs = [...segment.matchAll(REF)].flatMap(numbersOf);
      const about = refs.length ? refs.includes(matcher.number) : named.length === 1 && named[0] === matcher.number;
      if (!about || !matcher.token.test(segment)) return false;
      return !ambiguousOptions(segment, matcher.family);
    });
  const leaked = new Set<number>();
  const add = (matcher: KeyMatcher) => {
    if (!proposed(matcher)) leaked.add(matcher.number);
  };

  const entries = (sentences: string[]): Entry[] =>
    sentences
      .map((raw) => (input.includeQuestions ? raw.replace(/[?？]+$/u, "").trim() : raw))
      .filter((text) => text && !REFUSAL.test(text) && !(!input.includeQuestions && text.endsWith("?")))
      .map((text) => ({
        text,
        refs: [...text.matchAll(REF)]
          .map((match) => ({ numbers: numbersOf(match).filter((number) => known.has(number)), index: match.index ?? 0, end: (match.index ?? 0) + match[0].length }))
          .filter((ref) => ref.numbers.length),
      }));
  const fine = entries(splitSentences(reply));
  const coarse = entries(splitCoarse(reply));

  // (c) the whole reply is the key, or opens with it and goes on with a reason.
  const stripped = reply
    .trim()
    .replace(new RegExp(`^(?:(?:đáp\\s*án|answer)\\s*(?:của\\s*)?)?(?:(?:${REF.source})\\s*)?(?:đáp\\s*án|answer)?(?:\\s+đúng|\\s+correct)?\\s*(?:là|is)?\\s*[:\\-–—→=]?\\s*`, "iu"), "")
    .trim();
  for (const matcher of matchers) if (named.includes(matcher.number) && (matcher.bare.test(stripped) || matcher.start.test(stripped))) add(matcher);

  // (b) a reference directly followed by the key: "Câu 5: X", "Question 5 is X"; a lone letter is judged per line.
  for (const matcher of matchers) {
    for (const entry of matcher.letter ? coarse : fine) {
      for (const ref of entry.refs) {
        const rest = entry.text.slice(ref.end);
        if (ref.numbers.includes(matcher.number) && (matcher.afterRef.test(rest) || (input.includeQuestions && matcher.afterRefLoose.test(rest)))) add(matcher);
      }
    }
  }
  // (b') numbered list lines and table rows: "5. FALSE", "6) NOT GIVEN", "5 : FALSE".
  for (const line of reply.split("\n")) {
    const item = /^\s*(?:[-•]\s*)?(?:(?:câu|question|q)\s*)?(\d{1,3})\s*[.:)\-–→=]\s*(.+)$/iu.exec(line);
    if (!item) continue;
    for (const matcher of matchers) if (matcher.number === Number(item[1]) && matcher.afterRef.test(`: ${item[2]}`)) add(matcher);
  }

  // (a) an assertion cue directly before the key, or the key and then "là đáp án".
  for (const entry of fine) {
    const listing = LISTING.test(entry.text.replace(/(?:phương\s+án|lựa\s+chọn)\s+(?:đúng|chính\s+xác)|(?:correct|right)\s+(?:option|choice)/giu, ""));
    if ((entry.text.match(OPTION_MARKERS) ?? []).length >= 2) continue;
    const owners = (index: number, end: number, anywhereAfter: boolean): number[] => {
      const before = entry.refs.filter((ref) => ref.index < index);
      if (before.length) return before[before.length - 1].numbers;
      // "chọn B cho câu 7": a reference right after the key still owns it.
      const after = entry.refs.find((ref) => anywhereAfter || /^[\s,]*(?:cho|for|of|ở|at)?[\s,]*$/iu.test(entry.text.slice(end, ref.index)));
      if (after) return after.numbers;
      // Other questions are named, but not around this key: it is about what the learner asked.
      return named;
    };
    for (const matcher of matchers) {
      for (const pattern of [matcher.strong, matcher.weak, matcher.labelFirst]) {
        for (const match of entry.text.matchAll(pattern)) {
          const index = match.index ?? 0;
          const prefix = entry.text.slice(0, index);
          if (listing && !OPTION_AFTER_CUE.test(match[0]) && pattern !== matcher.labelFirst) continue;
          if ((prefix.match(/["“”]/g) ?? []).length % 2 === 1) continue; // inside a quotation
          if (!entry.refs.some((ref) => ref.index < index) && CONDITIONAL.test(entry.text)) continue;
          if (pattern === matcher.strong && RESTATED.test(prefix)) continue;
          if (owners(index, index + match[0].length, pattern === matcher.labelFirst).includes(matcher.number)) add(matcher);
        }
      }
    }
  }
  return leaked.size ? { questionNumbers: [...leaked].sort((a, b) => a - b) } : null;
}

/** Whether a text offers several alternatives of the same kind (A, B and C; TRUE or FALSE) rather than one. */
function ambiguousOptions(text: string, family: KeyMatcher["family"]): boolean {
  const distinct = (pattern: RegExp, normalise = (value: string) => value) => new Set([...text.matchAll(pattern)].map((match) => normalise(match[0]))).size > 1;
  if (family === "letter") return distinct(/(?<![\p{L}\p{N}])[A-H](?![\p{L}\p{N}])/gu);
  if (family === "label") return distinct(/NOT\s+GIVEN|TRUE|FALSE|YES|NO/giu, (value) => value.toUpperCase().replace(/\s+/g, " "));
  if (family === "roman") return distinct(/(?<![\p{L}\p{N}])(?:i{1,3}|iv|vi{0,3}|ix|x)(?![\p{L}\p{N}])/gu);
  return false;
}

/** What the tutor says instead of a reply that gave the answer away. Fixed text: nothing the model wrote is shown. */
export function answerGuardReply(questionNumbers: number[]): { reply: string; suggestions: string[] } {
  const which = questionNumbers.length === 1 ? `câu ${questionNumbers[0]}` : questionNumbers.length ? `các câu ${questionNumbers.join(", ")}` : "câu này";
  return {
    reply: [
      `Mình chưa thể đưa đáp án ${which} khi bạn chưa nộp bài, vì tự tìm ra đáp án mới là phần luyện tập quan trọng nhất. Mình có thể hướng dẫn bạn cách tìm:`,
      "- Gạch chân các từ khóa trong câu hỏi (tên riêng, số liệu, danh từ chính) và nghĩ trước các cách diễn đạt khác của chúng.",
      "- Lướt bài đọc để tìm đoạn chứa các từ khóa hoặc cách diễn đạt tương đương, rồi đọc kỹ đoạn đó.",
      "- So sánh ý của câu hỏi với ý của đoạn văn, rồi tự đưa ra đáp án của bạn. Sau khi nộp bài, mình sẽ cùng bạn xem lại và giải thích chi tiết.",
    ].join("\n"),
    suggestions: ["Làm sao để tìm đoạn chứa đáp án?", "Cách nhận biết paraphrase trong bài đọc?", "Cách làm dạng câu hỏi này là gì?"],
  };
}

/** Lowercase, no diacritics, letters and digits only, single spaces: " cortisol " matches "Cortisol," or "CORTISOL". */
function normaliseForKey(text: string): string {
  return ` ${text.normalize("NFD").replace(/\p{M}+/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

/**
 * QA8-010. detectAnswerLeak deliberately ignores quoted text, but for a completion or short-answer question
 * the sentence that holds the evidence holds the key too, so quoting the passage hands the answer over
 * ("...hormones such as cortisol"). Before submission a reply leaks such a key when the key sits inside text
 * copied from the source: a quoted span that occurs in the passage/transcript, or a run of 4 consecutive
 * words that does. The key as a bare ordinary word ("IELTS Reading", "research methods") is not a leak:
 * meta words and words of the lesson title never count, and "câu 11: reading" is detectAnswerLeak's job.
 * Only questions the learner named or the reply numbers; whole-word, case- and diacritic-insensitive; keys of
 * 3 characters or fewer, keys already in the question's own wording, and keys the learner wrote themself
 * (oracle-safe) are skipped. Without `source` nothing can be judged, so nothing is flagged.
 */
const META_WORDS = new Set(["ielts", "reading", "listening", "writing", "speaking", "test", "exam", "passage", "question", "questions", "part", "section"]);
const COPY_WINDOW = 4;

const tokensOf = (text: string): string[] => normaliseForKey(text).trim().split(" ").filter(Boolean);

function indexesOf(haystack: string[], needle: string[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + needle.length <= haystack.length; i += 1) if (needle.every((token, offset) => haystack[i + offset] === token)) found.push(i);
  return found;
}

function copiedFromSource(replyText: string, key: string[], source: string): boolean {
  const reply = tokensOf(replyText);
  const hasRun = (tokens: string[]) => source.includes(` ${tokens.join(" ")} `);
  for (const at of indexesOf(reply, key)) {
    const size = Math.max(COPY_WINDOW, key.length);
    if (reply.length < size) continue;
    for (let start = Math.max(0, at + key.length - size); start <= Math.min(at, reply.length - size); start += 1) {
      if (hasRun(reply.slice(start, start + size))) return true;
    }
  }
  const quoted = [...replyText.matchAll(/["“”‘’]([^"“”‘’]{3,}?)["“”‘’]|(?<![\p{L}\p{N}])'([^']{3,}?)'(?![\p{L}\p{N}])/gu)].map((match) => tokensOf(match[1] ?? match[2] ?? ""));
  return quoted.some((span) => span.length >= 2 && indexesOf(span, key).length > 0 && hasRun(span));
}

/** Distinct words of the learner's message that are real passage words (4+ letters, not in the question or title). */
function learnerCandidates(learnerTokens: string[], source: string, stem: string, title: Set<string>): number {
  return learnerTokens.filter((token) => token.length >= 4 && !/^\d+$/.test(token) && !META_WORDS.has(token) && !title.has(token) && !stem.includes(` ${token} `) && source.includes(` ${token} `)).length;
}

export function detectCompletionKeyLeak(input: { reply: string; learnerText: string; questions: GuardQuestion[] }): AnswerLeak | null {
  const completion = input.questions.filter((question) => question.completion && question.source);
  if (!completion.length) return null;
  const replyText = stripMarkdown(input.reply);
  const learner = normaliseForKey(input.learnerText);
  const learnerTokens = [...new Set(tokensOf(input.learnerText))];
  const numbered = new Set([...questionNumbersIn(input.learnerText), ...questionNumbersIn(replyText)]);
  const leaked: number[] = [];
  for (const question of completion) {
    if (!numbered.has(question.questionNumber)) continue;
    const source = normaliseForKey(question.source!);
    const stem = question.stem ? normaliseForKey(question.stem) : "";
    const title = new Set(tokensOf(question.title ?? ""));
    const hit = question.keys.some((key) => {
      const needle = normaliseForKey(key);
      const tokens = tokensOf(key);
      if (needle.trim().length <= 3 || !tokens.length) return false;
      if (tokens.every((token) => META_WORDS.has(token) || title.has(token))) return false;
      if (stem.includes(needle)) return false;
      // The learner's own word is never a leak, but a message that lists several words from the passage proposes none
      // of them: otherwise naming a handful of candidates would whitelist the key.
      if (learner.includes(needle) && learnerCandidates(learnerTokens, source, stem, title) < 2) return false;
      return copiedFromSource(replyText, tokens, source);
    });
    if (hit) leaked.push(question.questionNumber);
  }
  return leaked.length ? { questionNumbers: leaked.sort((a, b) => a - b) } : null;
}

export function mergeLeaks(...leaks: (AnswerLeak | null)[]): AnswerLeak | null {
  const numbers = [...new Set(leaks.flatMap((leak) => leak?.questionNumbers ?? []))].sort((a, b) => a - b);
  return numbers.length ? { questionNumbers: numbers } : null;
}
