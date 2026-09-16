import { z } from "zod";

// RD-22A: `text` is "selected word/short phrase only" (RD-21A's own
// eligibility rule already keeps a Practice selection sub-sentence on the
// client — see practiceVocabMatch in ReadingExamPage.tsx) — 100 chars is a
// generous ceiling for a short phrase/collocation, never a whole sentence.
// `context` is one containing sentence; passage sentences in this app's
// current lesson data run well under this, 1000 chars leaves headroom
// without letting the request body grow unbounded. Both are server-owned
// limits — the client's own UI-level eligibility check is not trusted as
// the only enforcement.
export const QUICK_TRANSLATE_TEXT_MAX_LENGTH = 100;
export const QUICK_TRANSLATE_CONTEXT_MAX_LENGTH = 1000;

// PLAT-02 §4.3: request schemas are strict — unrecognized fields are
// rejected, not silently ignored.
export const QuickTranslateRequestSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, "text must not be empty")
      .max(
        QUICK_TRANSLATE_TEXT_MAX_LENGTH,
        `text must be at most ${QUICK_TRANSLATE_TEXT_MAX_LENGTH} characters`,
      ),
    context: z
      .string()
      .trim()
      .min(1, "context must not be empty")
      .max(
        QUICK_TRANSLATE_CONTEXT_MAX_LENGTH,
        `context must be at most ${QUICK_TRANSLATE_CONTEXT_MAX_LENGTH} characters`,
      ),
  })
  .strict();

export type QuickTranslateRequest = z.infer<typeof QuickTranslateRequestSchema>;

export type QuickTranslateResponse = {
  translatedText: string;
};

export type ValidationFieldErrors = Record<string, string>;

/**
 * Maps a Zod failure into PLAT-02's documented VALIDATION_FAILED shape —
 * one code, a per-field map, so a client can highlight the right inputs
 * without parsing prose. `REQUIRED`/`TOO_LONG`/`INVALID` are the only
 * tokens this endpoint's own schema can produce; kept as literal strings
 * rather than a shared enum since no other endpoint exists yet to share
 * one with.
 */
export function toValidationFieldErrors(
  error: z.ZodError,
): ValidationFieldErrors {
  const fields: ValidationFieldErrors = {};

  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.join(".") : "_root";

    if (field in fields) continue;

    if (issue.code === "unrecognized_keys") {
      fields[field] = "UNKNOWN_FIELD";
      continue;
    }

    if (issue.code === "too_big") {
      fields[field] = "TOO_LONG";
      continue;
    }

    if (issue.code === "too_small" || issue.code === "invalid_type") {
      fields[field] = "REQUIRED";
      continue;
    }

    fields[field] = "INVALID";
  }

  return fields;
}
