import type {
  LearningPriority,
  LexiconEntry,
  LexiconEntryType,
  LexiconExample,
  LexiconLevel,
  LexiconOccurrence,
  LexiconSource,
  TransferValue,
} from "../../types/readingStudy.types";

const LEXICON_LEVELS = new Set<LexiconLevel>([
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
  "B2-C1",
  "C1-C2",
]);

const LEXICON_ENTRY_TYPES = new Set<LexiconEntryType>([
  "word",
  "phrase",
  "collocation",
  "phrasal verb",
  "idiom",
  "compound adjective",
  "compound noun",
  "noun phrase",
  "verb phrase",
  "adjective phrase",
  "adverb phrase",
  "linking phrase",
  "academic phrase",
  "question phrase",
  "paraphrase",
  "trap language",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function getOptionalString(value: unknown) {
  const text = getString(value);

  return text || undefined;
}

function getStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => getString(item))
    .filter((item) => item.length > 0);
}

function getLexiconLevel(value: unknown): LexiconLevel | undefined {
  const level = getString(value);

  return LEXICON_LEVELS.has(level as LexiconLevel)
    ? (level as LexiconLevel)
    : undefined;
}

function getLexiconEntryType(value: unknown): LexiconEntryType {
  const type = getString(value).toLowerCase();

  return LEXICON_ENTRY_TYPES.has(type as LexiconEntryType)
    ? (type as LexiconEntryType)
    : "word";
}

function getExampleBank(value: unknown): LexiconExample[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (!isRecord(item)) return [];

    const en = getString(item.en);
    const vi = getString(item.vi);

    if (!en || !vi) return [];

    return [
      {
        en,
        vi,
        focus: getOptionalString(item.focus),
      },
    ];
  });
}

function getOccurrences({
  value,
  passageNumber,
}: {
  value: unknown;
  passageNumber: number;
}): LexiconOccurrence[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (!isRecord(item)) return [];

    const paragraphId = getString(item.paragraphId);

    if (!paragraphId) return [];

    return [
      {
        passageNumber,
        paragraphId,
        sentenceId: getOptionalString(item.sentenceId),
        quote: getOptionalString(item.quote),
      },
    ];
  });
}

function getSource(value: unknown): LexiconSource {
  const source = getString(value).toLowerCase();

  if (source === "question" || source === "question_language") {
    return "QUESTION_LANGUAGE";
  }

  if (source === "teacher" || source === "teacher_curated") {
    return "TEACHER_CURATED";
  }

  if (source === "answer_critical") {
    return "ANSWER_CRITICAL";
  }

  if (source === "academic_transfer") {
    return "ACADEMIC_TRANSFER";
  }

  return "PASSAGE_TEXT";
}

function isAnswerCriticalItem(item: Record<string, unknown>) {
  if (item.isAnswerCritical === true) return true;

  const source = getString(item.source).toLowerCase();
  const priority = getString(item.learningPriority).toLowerCase();
  const type = getString(item.type).toLowerCase();

  return (
    source === "answer_critical" ||
    priority === "essential" ||
    type === "trap language" ||
    type === "trap"
  );
}

function getTransferValue({
  item,
  collocations,
  exampleBank,
}: {
  item: Record<string, unknown>;
  collocations: string[];
  exampleBank: LexiconExample[];
}): TransferValue {
  const transferValue = getString(item.transferValue).toLowerCase();

  if (transferValue === "high" || transferValue === "transferable") {
    return "high";
  }

  if (transferValue === "low") {
    return "low";
  }

  if (collocations.length > 0 || exampleBank.length > 0) {
    return "high";
  }

  return "medium";
}

function getLearningPriority(
  item: Record<string, unknown>,
): LearningPriority {
  if (isAnswerCriticalItem(item)) return "essential";

  const priority = getString(item.learningPriority).toLowerCase();

  if (priority === "deep" || priority === "optional") {
    return priority;
  }

  return "core";
}

export function convertV26VocabularyToLexiconEntries(
  vocabulary: unknown[],
  passageNumber: number,
): LexiconEntry[] {
  if (!Array.isArray(vocabulary) || !Number.isFinite(passageNumber)) {
    return [];
  }

  return vocabulary.flatMap((item) => {
    if (!isRecord(item)) return [];

    const id = getString(item.id);
    const text = getString(item.text);
    const meaningVi = getString(item.meaningVi);
    const simpleMeaningEn = getString(item.simpleMeaningEn);

    if (!id || !text || !meaningVi || !simpleMeaningEn) return [];

    const collocations = getStringArray(item.collocations);
    const synonyms = getStringArray(item.synonyms);
    const exampleBank = getExampleBank(item.exampleBank);
    const occurrences = getOccurrences({
      value: item.passageOccurrences,
      passageNumber,
    });

    return [
      {
        id,
        text,
        normalizedText: text.toLowerCase().trim(),

        level: getLexiconLevel(item.level),
        type: getLexiconEntryType(item.type),

        ipaUK: getOptionalString(item.ipaUK),
        ipaUS: getOptionalString(item.ipaUS),

        meaningVi,
        simpleMeaningEn,
        contextMeaningEn: getOptionalString(item.contextMeaningEn),
        contextMeaningVi: getOptionalString(item.contextMeaningVi),

        collocations,
        synonyms,
        exampleBank,
        occurrences,

        source: getSource(item.source),
        learningPriority: getLearningPriority(item),
        transferValue: getTransferValue({
          item,
          collocations,
          exampleBank,
        }),

        isAnswerCritical: isAnswerCriticalItem(item) || undefined,
        spoilerLevel: "SAFE_BEFORE_ATTEMPT",
      },
    ];
  });
}
