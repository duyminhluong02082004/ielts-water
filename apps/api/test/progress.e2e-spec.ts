import { describe, expect, it } from "vitest";
import {
  buildBuckets,
  bucketKeyFor,
  computeStreak,
  percentage,
  resolveLesson,
  shiftDay,
  type Catalog,
} from "../src/progress/progress-rules";
import { ProgressActivityQuerySchema } from "../src/progress/progress.schema";

const catalog: Catalog = {
  listening: new Map([["community-centre-enrolment-demo", { title: "Community Centre" }]]),
  writing: new Map([["wrt-t1-bar-chart", { title: "Bar chart", task: 1 }]]),
  speakingTopics: new Map([
    ["spk-p1-hometown", { title: "Hometown", part: 1 }],
    ["spk-p2-useful-technology", { title: "Useful technology", part: 2 }],
  ]),
  speakingMockTests: new Map([["spk-mock-01", { title: "Mock 1" }]]),
};

describe("resolving an attempt's content", () => {
  it("recognises a full Listening test and a single-section practice", () => {
    expect(resolveLesson("LISTENING", "community-centre-enrolment-demo", catalog)).toMatchObject({ kind: "FULL_TEST" });
    expect(resolveLesson("LISTENING", "community-centre-enrolment-demo:section-3", catalog)).toMatchObject({
      kind: "SECTION",
      section: 3,
      contentSlug: "community-centre-enrolment-demo",
    });
  });

  it("takes Writing's task number and Speaking's part from the catalogue, not the slug", () => {
    expect(resolveLesson("WRITING", "wrt-t1-bar-chart", catalog)).toMatchObject({ kind: "TASK", task: 1 });
    expect(resolveLesson("SPEAKING", "spk-p2-useful-technology", catalog)).toMatchObject({ kind: "PART", part: 2 });
    expect(resolveLesson("SPEAKING", "spk-mock-01", catalog)).toMatchObject({ kind: "MOCK_TEST" });
  });

  it("returns null for content that does not exist, so it can never count as completed", () => {
    expect(resolveLesson("LISTENING", "community-centre-enrolment:section-2", catalog)).toBeNull();
    expect(resolveLesson("WRITING", "wrt-t2-retired", catalog)).toBeNull();
    expect(resolveLesson("SPEAKING", "spk-p9-nothing", catalog)).toBeNull();
  });
});

describe("activity buckets", () => {
  const now = new Date("2026-09-30T20:00:00Z"); // 2026-10-01 03:00 in Ho Chi Minh City

  it("gives exactly N days ending today in the learner's time zone", () => {
    const buckets = buildBuckets("7d", "Asia/Ho_Chi_Minh", now, null);
    expect(buckets.keys).toHaveLength(7);
    expect(buckets.keys.at(-1)).toBe("2026-10-01");
    expect(buckets.keys[0]).toBe("2026-09-25");
    expect(buildBuckets("7d", "UTC", now, null).keys.at(-1)).toBe("2026-09-30");
  });

  it("puts an attempt on the learner's local day", () => {
    expect(bucketKeyFor(new Date("2026-09-30T18:30:00Z"), "Asia/Ho_Chi_Minh", "day")).toBe("2026-10-01");
    expect(bucketKeyFor(new Date("2026-09-30T18:30:00Z"), "UTC", "day")).toBe("2026-09-30");
  });

  it("starts 'all time' at the first activity and switches to months for a long history", () => {
    const short = buildBuckets("all", "UTC", now, new Date("2026-09-28T10:00:00Z"));
    expect(short).toMatchObject({ granularity: "day", keys: ["2026-09-28", "2026-09-29", "2026-09-30"] });

    const long = buildBuckets("all", "UTC", now, new Date("2026-01-15T10:00:00Z"));
    expect(long.granularity).toBe("month");
    expect(long.keys[0]).toBe("2026-01");
    expect(long.keys.at(-1)).toBe("2026-09");
    expect(long.keys).toHaveLength(9);
  });

  it("has no buckets for 'all time' when there is no activity", () => {
    expect(buildBuckets("all", "UTC", now, null).keys).toEqual([]);
  });
});

describe("study streak", () => {
  const days = (...list: string[]) => new Set(list);

  it("counts consecutive days ending today", () => {
    expect(computeStreak(days("2026-09-28", "2026-09-29", "2026-09-30"), "2026-09-30")).toEqual({ current: 3, longest: 3, activeToday: true });
  });

  it("keeps the streak alive while today is still open", () => {
    expect(computeStreak(days("2026-09-28", "2026-09-29"), "2026-09-30")).toEqual({ current: 2, longest: 2, activeToday: false });
  });

  it("resets after a whole missed day, but remembers the longest run", () => {
    expect(computeStreak(days("2026-09-20", "2026-09-21", "2026-09-22", "2026-09-28"), "2026-09-30")).toEqual({ current: 0, longest: 3, activeToday: false });
  });

  it("crosses month and year boundaries", () => {
    expect(computeStreak(days("2026-12-31", "2027-01-01"), "2027-01-01").current).toBe(2);
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("is zero with no study days", () => {
    expect(computeStreak(new Set(), "2026-09-30")).toEqual({ current: 0, longest: 0, activeToday: false });
  });
});

describe("percentages and query validation", () => {
  it("never divides by zero and keeps one decimal", () => {
    expect(percentage(0, 0)).toBe(0);
    expect(percentage(5, 7)).toBe(71.4);
  });

  it("rejects an unknown time zone and defaults range and zone", () => {
    expect(ProgressActivityQuerySchema.safeParse({ tz: "Mars/Olympus" }).success).toBe(false);
    expect(ProgressActivityQuerySchema.parse({})).toEqual({ range: "30d", tz: "UTC" });
  });
});
