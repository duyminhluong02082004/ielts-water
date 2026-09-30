import { createHash } from "node:crypto";

/**
 * CNT-02 §2: a hash of the answer-affecting content of an item, formatted
 * `sha256:<16 hex>`. Callers pass only the fields that could change whether an
 * answer is right (question text, options, answer key, evidence source) — not
 * titles or study helpers. Key order never changes the value.
 */
export function contentVersion(answerAffecting: unknown): string {
  const digest = createHash("sha256").update(canonicalJson(answerAffecting)).digest("hex");
  return `sha256:${digest.slice(0, 16)}`;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
}
