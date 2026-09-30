import { SPEAKING_AUTHOR, type SeedSpeakingMockTest } from "./types";

// Each full test is two Part 1 topics, one cue card, and the Part 3
// discussion that follows that cue card — the order of a real Speaking test.
const test = (
  number: number,
  title: string,
  difficulty: SeedSpeakingMockTest["difficulty"],
  estimatedBand: string,
  part1: [string, string],
  part2: string,
  part3: string,
): SeedSpeakingMockTest => ({
  slug: `spk-mock-${String(number).padStart(2, "0")}`,
  title,
  difficulty,
  estimatedBand,
  part1TopicSlugs: part1.map((slug) => `spk-p1-${slug}`),
  part2TopicSlug: `spk-p2-${part2}`,
  part3TopicSlug: `spk-p3-${part3}`,
  origin: "ORIGINAL",
  author: SPEAKING_AUTHOR,
});

export const seedSpeakingMockTestList: SeedSpeakingMockTest[] = [
  test(1, "Technology in everyday life", "MEDIUM", "5.5-7.0", ["hometown", "technology"], "useful-technology", "technology-and-society"),
  test(2, "People who shape us", "MEDIUM", "5.5-7.0", ["family", "friends"], "person-who-inspires-you", "role-models"),
  test(3, "Places and city life", "MEDIUM", "5.5-7.0", ["home", "transport"], "quiet-place", "city-life-and-noise"),
  test(4, "Learning at school", "MEDIUM", "5.5-7.0", ["study", "hobbies"], "favourite-teacher", "role-of-teachers"),
  test(5, "Travel and tourism", "MEDIUM", "5.5-7.0", ["weather", "food"], "memorable-journey", "tourism"),
  test(6, "Work and careers", "MEDIUM", "6.0-7.5", ["work", "shopping"], "dream-job", "careers-and-work"),
  test(7, "Celebrations and traditions", "MEDIUM", "5.5-7.0", ["family", "food"], "memorable-celebration", "traditions-and-festivals"),
  test(8, "Staying active", "MEDIUM", "5.5-7.0", ["hobbies", "weather"], "outdoor-activity", "sport-and-health"),
  test(9, "Things we own", "HARD", "6.0-7.5", ["shopping", "home"], "item-you-repaired", "repair-and-waste"),
  test(10, "Mistakes and lessons", "HARD", "6.0-7.5", ["study", "technology"], "learned-from-mistake", "learning-from-failure"),
];
