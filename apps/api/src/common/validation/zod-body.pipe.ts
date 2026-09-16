import { BadRequestException, PipeTransform } from "@nestjs/common";
import type { ZodError, ZodType } from "zod";

/**
 * Parses a request body (or query) against a Zod schema and, on failure,
 * throws PLAT-02 §5's VALIDATION_FAILED with the field map — the shape RD-22A
 * established inline in QuickTranslateController.
 *
 * Generalised here rather than copied: BE-03 adds many endpoints, and the same
 * fifteen lines repeated per controller is fifteen chances for one to drift
 * into a different error shape. HttpExceptionFilter already forwards
 * `code`/`details` verbatim, so this needs no filter change.
 *
 * Usage: `@Body(new ZodBodyPipe(SaveVocabularySchema)) body: SaveVocabulary`
 */
export class ZodBodyPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new BadRequestException({
        code: "VALIDATION_FAILED",
        message: "Request body failed validation.",
        details: { fields: toValidationFieldErrors(result.error) },
      });
    }

    return result.data;
  }
}

export type ValidationFieldErrors = Record<string, string>;

/**
 * One machine-readable reason per offending field. The tokens are RD-22A's —
 * REQUIRED / TOO_LONG / UNKNOWN_FIELD / INVALID — deliberately identical, so
 * a client branches on the same vocabulary whichever endpoint answered. Two
 * endpoints returning different codes for the same Zod failure would be a
 * contract split, not a detail.
 *
 * One deliberate difference from that first version: an unrecognized key is
 * reported **under its own name**, not under a single `_root` entry. Zod puts
 * the rejected keys in `issue.keys` and leaves `path` empty, so the obvious
 * `path.join(".")` collapses `{ surprise: true, alsoWrong: 1 }` to one
 * nameless entry — which defeats the point of a field map. Caught by
 * vocabulary.e2e-spec.ts asserting the key is actually named.
 *
 * Nested paths join with "." ("provenance.contentRef.lessonId"); array indices
 * keep their position ("items.0.term"). The first issue per path wins — a
 * field with two problems reports the one to fix first.
 */
export function toValidationFieldErrors(error: ZodError): ValidationFieldErrors {
  const fields: ValidationFieldErrors = {};

  const set = (field: string, code: string): void => {
    if (field in fields) return;
    fields[field] = code;
  };

  for (const issue of error.issues) {
    const prefix = issue.path.length > 0 ? `${issue.path.join(".")}.` : "";
    const field = issue.path.length > 0 ? issue.path.join(".") : "_root";

    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) set(`${prefix}${key}`, "UNKNOWN_FIELD");
      continue;
    }

    if (issue.code === "too_big") {
      set(field, "TOO_LONG");
      continue;
    }

    if (issue.code === "too_small" || issue.code === "invalid_type") {
      set(field, "REQUIRED");
      continue;
    }

    set(field, "INVALID");
  }

  return fields;
}
