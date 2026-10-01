import { Logger } from "@nestjs/common";
import { AiError } from "./ai.types";

const MAX_RETRY_DELAY_MS = 5 * 60_000;

export type AiJobHandlers = {
  /**
   * Atomically move the row PENDING → PROCESSING (incrementing its attempt
   * count) and return that count — or null if another worker, or nobody,
   * should run it (already claimed, finished, or deleted).
   */
  claim(id: string): Promise<number | null>;
  /** Do the work and store COMPLETED. Throw to fail. */
  run(id: string): Promise<void>;
  /** Store the failure: back to PENDING when `retry`, otherwise FAILED. */
  recordFailure(id: string, failure: { code: string; message: string; retry: boolean }): Promise<void>;
};

export type AiJobQueueOptions = {
  name: string;
  maxAttempts?: number;
  baseRetryDelayMs?: number;
};

/**
 * The in-process queue shared by every AI job type — the same design as
 * PronunciationJobsService: one API instance, no Redis, the database row is
 * the source of truth, so a restart loses nothing (the owner re-enqueues
 * PENDING rows on boot). Jobs run one at a time; AiService additionally
 * paces calls under the provider's rate limit.
 */
export class AiJobQueue {
  private readonly logger: Logger;
  private readonly queue: string[] = [];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private running = false;
  private stopped = false;
  private readonly maxAttempts: number;
  private readonly baseRetryDelayMs: number;

  constructor(
    private readonly handlers: AiJobHandlers,
    options: AiJobQueueOptions,
  ) {
    this.logger = new Logger(`AiJobQueue:${options.name}`);
    this.maxAttempts = options.maxAttempts ?? 3;
    this.baseRetryDelayMs = options.baseRetryDelayMs ?? 5_000;
  }

  /** Idempotent: an id already waiting is not queued twice. */
  enqueue(id: string): void {
    if (this.stopped) return;
    if (!this.queue.includes(id)) this.queue.push(id);
    void this.drain();
  }

  /** Resolves once the queue is empty and nothing is running (tests, shutdown). */
  async idle(): Promise<void> {
    while (this.running || this.queue.length) await new Promise((resolve) => setTimeout(resolve, 10));
  }

  stop(): void {
    this.stopped = true;
    this.queue.length = 0;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length && !this.stopped) {
        const id = this.queue.shift() as string;
        await this.process(id).catch((error: unknown) =>
          this.logger.error(`Job ${id} crashed: ${error instanceof Error ? error.message : String(error)}`),
        );
      }
    } finally {
      this.running = false;
    }
  }

  private async process(id: string): Promise<void> {
    const attempts = await this.handlers.claim(id);
    if (attempts === null) return;

    try {
      await this.handlers.run(id);
    } catch (error: unknown) {
      const known = error instanceof AiError ? error : null;
      const code = known?.code ?? "INTERNAL_ERROR";
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      // Unknown errors are bugs on our side: retrying would only repeat them.
      const retry = Boolean(known?.transient) && attempts < this.maxAttempts;

      await this.handlers.recordFailure(id, { code, message, retry }).catch(() => undefined);
      this.logger.warn(`Job ${id} ${retry ? "will retry" : "failed"} (${code}): ${message}`);

      if (retry && !this.stopped) {
        // Exponential, so a busy free-tier provider gets time to recover; never
        // sooner than the provider asked for.
        const backoff = Math.min(this.baseRetryDelayMs * 2 ** (attempts - 1), MAX_RETRY_DELAY_MS);
        const delay = Math.max(known?.retryAfterMs ?? 0, backoff);
        const timer = setTimeout(() => {
          this.timers.delete(timer);
          this.enqueue(id);
        }, delay);
        this.timers.add(timer);
      }
    }
  }
}
