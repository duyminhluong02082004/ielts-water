import type { ContentItem } from "../../lib/api/adminClient";
import { getCategoryLabel as getSpeakingCategoryLabel } from "../speaking/speakingLabels";
import { getCategoryLabel as getWritingCategoryLabel } from "../writing/writingLabels";

/** "ADVANTAGE_DISADVANTAGE" -> "Advantage disadvantage": a readable last resort for a code nobody has a label for. */
function humanize(code: string): string {
  const text = code.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * ADM-02 — the second line under a lesson's title. The API sends Writing / Speaking categories as raw codes
 * (the same ones the learner pages translate), so translate them with those pages' own label maps.
 */
export function contentDetail(item: Pick<ContentItem, "skill" | "type" | "detail">): string {
  if (item.skill === "WRITING") {
    const task = item.type === "task1" ? 1 : 2;
    try {
      const label = getWritingCategoryLabel({ task, category: item.detail } as Parameters<typeof getWritingCategoryLabel>[0]);
      return label ?? humanize(item.detail);
    } catch {
      return humanize(item.detail);
    }
  }
  if (item.skill === "SPEAKING" && item.type !== "mock") return getSpeakingCategoryLabel(item.detail);
  return item.detail;
}
