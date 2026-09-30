import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import { PronunciationAssessmentError, type PcmAudio } from "./pronunciation.types";

const SAMPLE_RATE = 16000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;
// A little above the longest answer the product records (Part 2, 2:00).
export const MAX_ASSESSED_SECONDS = 180;
const TRANSCODE_TIMEOUT_MS = 60_000;

/**
 * Browsers record WebM/Opus (Chrome, Firefox) or MP4/AAC (Safari); speech
 * providers want plain PCM. ffmpeg (bundled by ffmpeg-static — nothing to
 * install on the host) decodes whichever arrived into mono 16 kHz 16-bit PCM.
 */
export function transcodeToPcm(audio: Buffer): Promise<PcmAudio> {
  if (!ffmpegPath) {
    return Promise.reject(new PronunciationAssessmentError("TRANSCODE_FAILED", "ffmpeg is not available on this platform", false));
  }

  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath as unknown as string, [
      "-loglevel", "error",
      "-i", "pipe:0",
      "-t", String(MAX_ASSESSED_SECONDS + 1),
      "-ac", "1",
      "-ar", String(SAMPLE_RATE),
      "-f", "s16le",
      "pipe:1",
    ]);

    const chunks: Buffer[] = [];
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new PronunciationAssessmentError("TRANSCODE_FAILED", "Audio conversion timed out", true));
    }, TRANSCODE_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new PronunciationAssessmentError("TRANSCODE_FAILED", `ffmpeg could not start: ${error.message}`, false));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const samples = Buffer.concat(chunks);
      if (code !== 0 || samples.length === 0) {
        reject(new PronunciationAssessmentError("AUDIO_UNREADABLE", `The recording could not be decoded${stderr ? `: ${stderr.trim().slice(0, 200)}` : ""}`, false));
        return;
      }
      const durationSeconds = samples.length / BYTES_PER_SECOND;
      if (durationSeconds > MAX_ASSESSED_SECONDS) {
        reject(new PronunciationAssessmentError("AUDIO_TOO_LONG", `Recording is longer than ${MAX_ASSESSED_SECONDS} seconds`, false));
        return;
      }
      resolve({ samples, sampleRate: SAMPLE_RATE, durationSeconds });
    });

    // A client can close stdin early if ffmpeg exits first; that surfaces as
    // the close handler above, not as an unhandled EPIPE.
    child.stdin.on("error", () => undefined);
    child.stdin.end(audio);
  });
}
