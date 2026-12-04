import type { ContentItem } from "../../lib/api/adminClient";

/**
 * ADM-02 — the learner page an admin opens to preview an item. Hidden content is
 * still shown to an ADMIN there (the API allows it), so the admin sees exactly
 * what the learners will see once it is shown again.
 */
export function contentPreviewHref(item: Pick<ContentItem, "skill" | "id" | "type">): string {
  const id = encodeURIComponent(item.id);
  switch (item.skill) {
    case "READING":
      return `/reading/${id}/start`;
    case "LISTENING":
      return `/listening/${id}/exam`;
    case "WRITING":
      return `/writing/${id}`;
    case "SPEAKING":
      return item.type === "mock" ? `/speaking/mock-test/${id}` : `/speaking/${item.type === "part2" ? "part-2" : item.type === "part3" ? "part-3" : "part-1"}/${id}`;
  }
}
