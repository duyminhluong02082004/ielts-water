import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";
import { AI_PROVIDER, AiError, type AiProvider } from "./ai.types";

export type AiTask<T> = {
  /** Short name for logs, e.g. "listening-explanation". */
  name: string;
  system: string;
  prompt: string;
  /** The output contract. Provider output that does not match it is rejected. */
  schema: z.ZodType<T>;
  maxOutputTokens?: number;
  temperature?: number;
  /** See AiRequest.lowLatency. */
  lowLatency?: boolean;
  /** See AiRequest.live. */
  live?: boolean;
};

export type AiResult<T> = {
  data: T;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

const DEFAULT_MAX_OUTPUT_TOKENS = 8_192;

const PROVIDER_UNSAFE_KEYWORDS = ["maxItems", "minItems", "maxLength", "minLength"];

function withoutKeys(node: unknown, keys: string[]): unknown {
  if (Array.isArray(node)) return node.map((entry) => withoutKeys(entry, keys));
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node as Record<string, unknown>)
        .filter(([key]) => !keys.includes(key))
        .map(([key, value]) => [key, withoutKeys(value, keys)]),
    );
  }
  return node;
}
const DEFAULT_TEMPERATURE = 0.2;

/**
 * The one entry point domain services use for AI. It owns what is the same
 * for every task: pacing background calls under the provider's rate limit
 * (live calls skip the wait but still take a slot), asking for
 * JSON that matches a schema, and refusing anything that does not match —
 * provider output is untrusted until it has passed the task's Zod schema.
 * Domain rules (e.g. "never contradict the answer key") stay in the domain.
 */
@Injectable()
export class AiService {
  private nextSlotAt = 0;
  private readonly jsonSchemas = new WeakMap<z.ZodType, Record<string, unknown>>();

  constructor(@Inject(AI_PROVIDER) private readonly provider: AiProvider | null) {}

  get isConfigured(): boolean {
    return this.provider !== null;
  }

  /** "gemini/gemini-3.8-flash" — stored beside each result for traceability. */
  get providerLabel(): string | null {
    return this.provider ? `${this.provider.name}/${this.provider.model}` : null;
  }

  async generate<T>(task: AiTask<T>): Promise<AiResult<T>> {
    if (!this.provider) throw new AiError("NOT_CONFIGURED", "No AI provider is configured");

    // A live call (a person is waiting) is never queued behind the spacing (one
    // slot every 12 s at 5/min); a 429 just moves on to the next model. It still
    // takes a slot, so background jobs back off behind live traffic.
    await this.waitForSlot(this.provider.requestsPerMinute, task.live === true);
    const raw = await this.provider.generate({
      system: task.system,
      prompt: task.prompt,
      jsonSchema: this.jsonSchemaFor(task.schema),
      maxOutputTokens: task.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      temperature: task.temperature ?? DEFAULT_TEMPERATURE,
      lowLatency: task.lowLatency,
      live: task.live,
    });

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.text);
    } catch {
      throw new AiError("MALFORMED_OUTPUT", `${task.name}: output is not valid JSON`);
    }
    const result = task.schema.safeParse(parsed);
    if (!result.success) {
      // Paths only — the output itself may echo learner content.
      const paths = result.error.issues.slice(0, 5).map((issue) => issue.path.join(".") || "(root)");
      throw new AiError("MALFORMED_OUTPUT", `${task.name}: output does not match the schema at ${paths.join(", ")}`);
    }

    return {
      data: result.data,
      provider: this.provider.name,
      model: raw.model,
      inputTokens: raw.inputTokens,
      outputTokens: raw.outputTokens,
    };
  }

  /** Spaces call starts evenly: N per minute means one every 60/N seconds. */
  private async waitForSlot(requestsPerMinute: number, skipWait: boolean): Promise<void> {
    const interval = Math.ceil(60_000 / requestsPerMinute);
    const now = Date.now();
    const startAt = Math.max(now, this.nextSlotAt);
    this.nextSlotAt = startAt + interval;
    if (!skipWait && startAt > now) await new Promise((resolve) => setTimeout(resolve, startAt - now));
  }

  private jsonSchemaFor(schema: z.ZodType): Record<string, unknown> {
    let jsonSchema = this.jsonSchemas.get(schema);
    if (!jsonSchema) {
      // Only the shape goes to the provider. Size limits stay in the Zod
      // schema, which checks every output anyway: Gemini rejects a schema with
      // many nested length/count limits as too complex (400), and "$schema" is
      // metadata, not a constraint.
      jsonSchema = withoutKeys(z.toJSONSchema(schema, { target: "draft-2020-12" }), PROVIDER_UNSAFE_KEYWORDS) as Record<string, unknown>;
      delete jsonSchema.$schema;
      this.jsonSchemas.set(schema, jsonSchema);
    }
    return jsonSchema;
  }
}
