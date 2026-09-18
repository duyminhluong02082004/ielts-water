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
        details: { fields: toValidationFieldErrors(result.error, value) },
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
 * A second difference, found the same way (attempts.e2e-spec.ts asserted that
 * a missing `skill` reports REQUIRED): **absence cannot be read off the issue
 * at all**, so this takes the parsed value too and looks.
 *
 * Zod reports a missing `z.enum()` member as `invalid_value`, not
 * `invalid_type` — from its point of view `undefined` simply is not one of the
 * allowed values. So the original `invalid_type` test called a missing `skill`
 * INVALID, which sends a client to inspect a value they never sent. Two
 * attempts to fix that from the issue alone were both wrong, and the reason is
 * worth recording: Zod does not populate `issue.input` on any of these issues
 * — not on `invalid_type`, not on `invalid_value`, not on `custom` — so
 * `input === undefined` is true for a field that was sent and a field that was
 * not, indistinguishably. Checking it reported an over-size `draftState` as
 * REQUIRED, i.e. "you did not send it" about something sent and too big.
 *
 * The only honest source is the request itself: walk `issue.path` into the
 * value that failed. Nothing there means the field is absent. This also
 * corrects pass 1's vocabulary endpoints, where `skill`, `sourceKind` and
 * `status` are all enums, and makes a *present* value of the wrong type
 * (`skill: 123`) INVALID rather than REQUIRED.
 *
 * Nested paths join with "." ("provenance.contentRef.lessonId"); array indices
 * keep their position ("items.0.term"). The first issue per path wins — a
 * field with two problems reports the one to fix first.
 */
export function toValidationFieldErrors(error: ZodError, input?: unknown): ValidationFieldErrors {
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

    // Absent, decided by looking rather than by inferring from the code.
    if (issue.path.length > 0 && valueAt(input, issue.path) === undefined) {
      set(field, "REQUIRED");
      continue;
    }

    if (issue.code === "too_big") {
      set(field, "TOO_LONG");
      continue;
    }

    // An empty string or empty array where one item is required reads as "not
    // provided" to a learner filling something in, not as "invalid".
    if (issue.code === "too_small") {
      set(field, "REQUIRED");
      continue;
    }

    set(field, "INVALID");
  }

  return fields;
}

/**
 * The value at a Zod issue path, or `undefined` if nothing is there. Returns
 * `undefined` rather than throwing when the path runs through a non-object,
 * because a caller who sent `provenance: "text"` produces an issue path that
 * goes deeper than their JSON does.
 */
function valueAt(root: unknown, path: readonly PropertyKey[]): unknown {
  let current = root;

  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<PropertyKey, unknown>)[key];
  }

  return current;
}
