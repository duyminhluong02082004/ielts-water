/**
 * The boundary between IELTS Water's domain services and whichever language
 * model is behind them. Domain code (Listening explanations, Writing
 * assessment, …) talks to AiService only; AiService talks to an AiProvider.
 * Swapping the provider never touches domain logic.
 */

export const AI_PROVIDER = Symbol("AI_PROVIDER");

export type AiRequest = {
  /** Stable instructions: role, rules, output contract. */
  system: string;
  /** The task input for this one call — only what the task needs. */
  prompt: string;
  /** JSON Schema the provider should constrain its output to. */
  jsonSchema: Record<string, unknown>;
  maxOutputTokens: number;
  temperature: number;
  /**
   * Answer without the model's extended reasoning: a short reply in seconds.
   * Says nothing about pacing or time limits — see `live`.
   */
  lowLatency?: boolean;
  /**
   * A person is waiting on this call right now (tutor chat, examiner follow-up).
   * Each model gets a short attempt and the whole failover chain a deadline,
   * and the call is not held back by the per-minute spacing. Background work
   * leaves it off and keeps the full timeout and the pacing.
   */
  live?: boolean;
};

export type AiRawResponse = {
  /** The model's text output — expected to be JSON, not yet trusted. */
  text: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  /** Background calls are spaced so the provider's per-minute limit is never exceeded (live ones are not held back). */
  readonly requestsPerMinute: number;
  generate(request: AiRequest): Promise<AiRawResponse>;
}

export type AiErrorCode =
  | "NOT_CONFIGURED"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "AUTH_ERROR"
  | "INVALID_REQUEST"
  | "PROVIDER_ERROR"
  | "BLOCKED"
  | "OUTPUT_TRUNCATED"
  | "MALFORMED_OUTPUT"
  // Output that parsed but failed a domain check: a quote not found in the
  // real content, or disagreement with the stored answer key.
  | "UNGROUNDED_OUTPUT"
  | "CONTRADICTS_ANSWER_KEY";

const TRANSIENT: ReadonlySet<AiErrorCode> = new Set([
  "TIMEOUT",
  "RATE_LIMITED",
  "PROVIDER_ERROR",
  "MALFORMED_OUTPUT",
  "UNGROUNDED_OUTPUT",
  "CONTRADICTS_ANSWER_KEY",
]);

/**
 * Every provider failure is turned into one of these. `message` is for logs
 * only — it never reaches a learner, and it never contains a credential.
 */
export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    /** How long the provider asked us to wait, when it said. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = "AiError";
  }

  get transient(): boolean {
    return TRANSIENT.has(this.code);
  }
}

/**
 * Lifecycle of any stored AI result (explanation, assessment). Mirrors
 * PronunciationAssessmentStatus; the row, not a queue, is the source of truth.
 */
export type AiResultStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
