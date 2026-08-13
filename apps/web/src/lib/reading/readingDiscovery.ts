import type { ReadingQuestionType } from "../../types/reading.types";
import type { ReadingListingCard } from "../../components/reading/readingListingMetadata";
import type { LearnerLessonState } from "./learnerLessonState";

export type ReadingDiscoveryProgress = "all" | "unseen" | "inProgress" | "completed";
export type ReadingDiscoverySort = "featured" | "recentlyPracticed" | "shortest" | "az";

export type ReadingDiscoveryQuery = {
  q: string;
  type: ReadingQuestionType | null;
  topic: string | null;
  progress: ReadingDiscoveryProgress;
  sort: ReadingDiscoverySort;
};

export const DEFAULT_READING_DISCOVERY_QUERY: ReadingDiscoveryQuery = {
  q: "",
  type: null,
  topic: null,
  progress: "all",
  sort: "featured",
};

const VALID_PROGRESS: ReadingDiscoveryProgress[] = [
  "all",
  "unseen",
  "inProgress",
  "completed",
];

const VALID_SORT: ReadingDiscoverySort[] = [
  "featured",
  "recentlyPracticed",
  "shortest",
  "az",
];

function normalizeSearchText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

// Unicode Combining Diacritical Marks block (U+0300–U+036F) — built via
// RegExp(string) rather than a /.../ literal so the source file never has
// to contain an actual combining-mark byte sequence.
const COMBINING_MARKS_PATTERN = new RegExp("[\\u0300-\\u036f]", "g");

type SearchParamsLike = {
  get(name: string): string | null;
};

// The single place that turns raw, untrusted query params into a safe
// ReadingDiscoveryQuery. A type/topic candidate is only accepted if it
// actually appears among currently available lessons — anything else
// (stale, malformed, or hand-edited) silently falls back to "no filter"
// rather than producing an impossible/empty state.
export function resolveReadingDiscoveryQuery({
  searchParams,
  availableQuestionTypes,
  availableTopics,
}: {
  searchParams: SearchParamsLike;
  availableQuestionTypes: ReadingQuestionType[];
  availableTopics: string[];
}): ReadingDiscoveryQuery {
  const q = normalizeSearchText(searchParams.get("q") ?? "");

  const rawType = searchParams.get("type");
  const type =
    rawType && (availableQuestionTypes as string[]).includes(rawType)
      ? (rawType as ReadingQuestionType)
      : null;

  const rawTopic = searchParams.get("topic");
  const topic = rawTopic && availableTopics.includes(rawTopic) ? rawTopic : null;

  const rawProgress = searchParams.get("progress");
  const progress = VALID_PROGRESS.includes(rawProgress as ReadingDiscoveryProgress)
    ? (rawProgress as ReadingDiscoveryProgress)
    : "all";

  const rawSort = searchParams.get("sort");
  const sort = VALID_SORT.includes(rawSort as ReadingDiscoverySort)
    ? (rawSort as ReadingDiscoverySort)
    : "featured";

  return { q, type, topic, progress, sort };
}

// Serializes only the non-default fields, so a fully-cleared query
// collapses back to a clean "" (no "?") rather than "?q=&type=&...".
export function buildReadingDiscoveryQueryString(
  query: ReadingDiscoveryQuery,
): string {
  const params = new URLSearchParams();

  if (query.q) params.set("q", query.q);
  if (query.type) params.set("type", query.type);
  if (query.topic) params.set("topic", query.topic);
  if (query.progress !== "all") params.set("progress", query.progress);
  if (query.sort !== "featured") params.set("sort", query.sort);

  const serialized = params.toString();

  return serialized ? `?${serialized}` : "";
}

export function getAvailableQuestionTypes(
  cards: ReadingListingCard[],
): ReadingQuestionType[] {
  const seen = new Set<ReadingQuestionType>();

  for (const card of cards) {
    if (card.availability !== "available") continue;

    for (const type of card.questionTypes) {
      seen.add(type);
    }
  }

  return [...seen];
}

export function getAvailableTopics(cards: ReadingListingCard[]): string[] {
  const seen = new Set<string>();

  for (const card of cards) {
    if (card.availability !== "available") continue;
    if (card.topic) seen.add(card.topic);
  }

  return [...seen];
}

function normalizeForSearch(value: string) {
  // NFD-normalize and strip combining marks so a plain-ASCII query like
  // "kakapo" matches a title like "The Kākāpō" — without this, the
  // diacritics make an exact substring match impossible for the most
  // natural way a learner would actually type the search.
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(COMBINING_MARKS_PATTERN, "")
    .replace(/\s+/g, " ");
}

export function matchesReadingDiscoverySearch(
  card: ReadingListingCard,
  query: string,
): boolean {
  if (!query) return true;

  const haystack = normalizeForSearch(
    [card.title, card.description, card.topic, card.source, ...card.questionTypeLabels].join(
      " ",
    ),
  );

  return haystack.includes(normalizeForSearch(query));
}

export function matchesReadingDiscoveryType(
  card: ReadingListingCard,
  type: ReadingQuestionType | null,
): boolean {
  if (!type) return true;

  return card.questionTypes.includes(type);
}

export function matchesReadingDiscoveryTopic(
  card: ReadingListingCard,
  topic: string | null,
): boolean {
  if (!topic) return true;

  return card.topic === topic;
}

// Coming Soon cards have no learnerState at all — they are visible only
// when the progress filter is "all", never under a specific state. A
// missing learnerState for an available lesson (learner-state resolution
// is an async, client-only read — see ReadingListPage) defaults to
// "unseen" rather than matching nothing: that is its actual meaning
// (no recorded history yet), and it avoids a flash of an empty result
// grid while the real value is still loading.
export function matchesReadingDiscoveryProgress(
  card: ReadingListingCard,
  progress: ReadingDiscoveryProgress,
  learnerState?: LearnerLessonState,
): boolean {
  if (progress === "all") return true;
  if (card.availability === "comingSoon") return false;

  return (learnerState?.learnerState ?? "unseen") === progress;
}

export function filterReadingDiscoveryCards(
  cards: ReadingListingCard[],
  query: ReadingDiscoveryQuery,
  learnerStatesById: Record<string, LearnerLessonState | undefined>,
): ReadingListingCard[] {
  return cards.filter(
    (card) =>
      matchesReadingDiscoverySearch(card, query.q) &&
      matchesReadingDiscoveryType(card, query.type) &&
      matchesReadingDiscoveryTopic(card, query.topic) &&
      matchesReadingDiscoveryProgress(card, query.progress, learnerStatesById[card.id]),
  );
}

export function sortReadingDiscoveryCards(
  cards: ReadingListingCard[],
  sort: ReadingDiscoverySort,
  learnerStatesById: Record<string, LearnerLessonState | undefined>,
): ReadingListingCard[] {
  // Registry/Featured order is the stable tiebreaker for every other
  // sort, and the sort itself for "featured" — captured up front so a
  // subsequent .sort() call (not guaranteed stable across every JS
  // engine version) can always fall back to it explicitly.
  const withFeaturedIndex = cards.map((card, featuredIndex) => ({
    card,
    featuredIndex,
  }));

  if (sort === "az") {
    withFeaturedIndex.sort(
      (a, b) =>
        a.card.title.localeCompare(b.card.title, undefined, {
          sensitivity: "base",
        }) || a.featuredIndex - b.featuredIndex,
    );
  } else if (sort === "shortest") {
    withFeaturedIndex.sort(
      (a, b) =>
        a.card.estimatedTime - b.card.estimatedTime ||
        a.featuredIndex - b.featuredIndex,
    );
  } else if (sort === "recentlyPracticed") {
    withFeaturedIndex.sort((a, b) => {
      const aTime = learnerStatesById[a.card.id]?.latestAttemptAt;
      const bTime = learnerStatesById[b.card.id]?.latestAttemptAt;

      if (!aTime && !bTime) return a.featuredIndex - b.featuredIndex;
      if (!aTime) return 1;
      if (!bTime) return -1;

      return (
        new Date(bTime).getTime() - new Date(aTime).getTime() ||
        a.featuredIndex - b.featuredIndex
      );
    });
  } else {
    withFeaturedIndex.sort((a, b) => a.featuredIndex - b.featuredIndex);
  }

  return withFeaturedIndex.map((entry) => entry.card);
}
