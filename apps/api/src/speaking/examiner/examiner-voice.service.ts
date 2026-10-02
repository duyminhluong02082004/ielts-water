import { createHash } from "node:crypto";
import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { STORAGE_SERVICE, type StorageService } from "../../storage/storage.service";

/**
 * AI-05 — the AI examiner's voice: Azure neural text-to-speech, on the same
 * free (F0) Speech resource as pronunciation assessment. Optional like every
 * integration here: without AZURE_SPEECH_KEY/REGION the examiner still runs,
 * and the browser speaks the lines itself.
 *
 * Every line is synthesised once. The mp3 is kept in storage under a hash of
 * voice + text, so the scripted questions — the same for every learner — cost
 * nothing after the first time, and the F0 character allowance goes on
 * follow-ups only. Calls are spaced to stay under F0's request rate.
 */

const DEFAULT_VOICE = "en-GB-RyanNeural";
const SYNTHESIS_TIMEOUT_MS = 15_000;
// F0 allows 20 synthesis requests a minute.
const MIN_INTERVAL_MS = 3_100;
const MEMORY_ENTRIES = 64;

export type ExaminerVoiceConfig = { key: string; region: string; voice: string };

export function examinerVoiceConfig(rawEnv: Record<string, unknown>): ExaminerVoiceConfig | null {
  const value = (name: string) => (typeof rawEnv[name] === "string" ? (rawEnv[name] as string).trim() : "");
  const key = value("AZURE_SPEECH_KEY");
  const region = value("AZURE_SPEECH_REGION");
  if (!key || !region) return null;
  const voice = value("EXAMINER_VOICE") || DEFAULT_VOICE;
  if (!/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(voice)) throw new Error("Invalid EXAMINER_VOICE — expected a neural voice name like en-GB-RyanNeural");
  return { key, region, voice };
}

@Injectable()
export class ExaminerVoiceService {
  private readonly logger = new Logger(ExaminerVoiceService.name);
  private readonly config = examinerVoiceConfig(process.env);
  private readonly memory = new Map<string, Buffer>();
  private readonly inFlight = new Map<string, Promise<Buffer>>();
  private nextSlotAt = 0;

  constructor(@Inject(STORAGE_SERVICE) private readonly storage: StorageService) {}

  get isConfigured(): boolean {
    return this.config !== null;
  }

  /** The examiner saying `text`, as mp3. 503 VOICE_UNAVAILABLE when it cannot be produced. */
  speech(text: string): Promise<Buffer> {
    if (!this.config) throw voiceUnavailable();
    const cacheKey = `tts/examiner/${createHash("sha256").update(`${this.config.voice}|${text}`).digest("hex").slice(0, 40)}.mp3`;

    const remembered = this.memory.get(cacheKey);
    if (remembered) return Promise.resolve(remembered);
    // Two requests for the same line (a prefetch and a play) share one synthesis.
    let pending = this.inFlight.get(cacheKey);
    if (!pending) {
      pending = this.load(cacheKey, text, this.config).finally(() => this.inFlight.delete(cacheKey));
      this.inFlight.set(cacheKey, pending);
    }
    return pending;
  }

  private async load(cacheKey: string, text: string, config: ExaminerVoiceConfig): Promise<Buffer> {
    if (this.storage.isConfigured) {
      try {
        const stored = await this.storage.get(cacheKey);
        this.remember(cacheKey, stored);
        return stored;
      } catch {
        // Not synthesised yet.
      }
    }

    const audio = await this.synthesise(text, config);
    this.remember(cacheKey, audio);
    if (this.storage.isConfigured) {
      await this.storage.put(cacheKey, audio, "audio/mpeg").catch((error: unknown) =>
        this.logger.warn(`Could not cache examiner speech: ${error instanceof Error ? error.message : error}`),
      );
    }
    return audio;
  }

  private async synthesise(text: string, config: ExaminerVoiceConfig): Promise<Buffer> {
    await this.waitForSlot();
    const ssml =
      `<speak version="1.0" xml:lang="en-GB"><voice name="${config.voice}">` +
      `<prosody rate="-6%">${escapeXml(text)}</prosody></voice></speak>`;

    let response: Response;
    try {
      response = await fetch(`https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": config.key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
          "User-Agent": "ielts-water",
        },
        body: ssml,
        signal: AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Examiner speech failed: ${error instanceof Error ? error.name : "network error"}`);
      throw voiceUnavailable();
    }
    if (!response.ok) {
      // Status only — the body may echo the request.
      this.logger.warn(`Examiner speech failed: Azure answered ${response.status}`);
      throw voiceUnavailable();
    }
    return Buffer.from(await response.arrayBuffer());
  }

  private remember(cacheKey: string, audio: Buffer): void {
    this.memory.set(cacheKey, audio);
    if (this.memory.size > MEMORY_ENTRIES) this.memory.delete(this.memory.keys().next().value as string);
  }

  private async waitForSlot(): Promise<void> {
    const now = Date.now();
    const startAt = Math.max(now, this.nextSlotAt);
    this.nextSlotAt = startAt + MIN_INTERVAL_MS;
    if (startAt > now) await new Promise((resolve) => setTimeout(resolve, startAt - now));
  }
}

function voiceUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({ code: "VOICE_UNAVAILABLE", message: "The examiner's voice is not available right now." });
}

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char] as string);
}
