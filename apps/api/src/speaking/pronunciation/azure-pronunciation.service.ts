import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import type { AzureSpeechConfig } from "./pronunciation.env";
import {
  PronunciationAssessmentError,
  type AssessedWord,
  type PcmAudio,
  type PronunciationAssessmentResult,
  type PronunciationAssessmentService,
} from "./pronunciation.types";

type AzureWord = {
  Word: string;
  Offset: number;
  Duration: number;
  PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: string };
  Phonemes?: { Phoneme: string; PronunciationAssessment?: { AccuracyScore?: number } }[];
};

type AzurePhrase = {
  RecognitionStatus: string;
  DisplayText?: string;
  NBest?: { Display?: string; PronunciationAssessment?: { ProsodyScore?: number }; Words?: AzureWord[] }[];
};

// Azure reports offsets and durations in 100-nanosecond ticks.
const TICKS_PER_SECOND = 10_000_000;
const MIN_TIMEOUT_MS = 90_000;

/**
 * Azure AI Speech pronunciation assessment, unscripted: no reference text, so
 * Azure recognises what was said and scores those words. Continuous
 * recognition handles answers longer than 30 seconds (Part 2). Scoring and
 * the overall-score aggregation follow Microsoft's own continuous-mode sample
 * (azure-samples/cognitive-services-speech-sdk, pronunciationAssessmentContinue.js).
 */
export class AzurePronunciationService implements PronunciationAssessmentService {
  readonly provider = "azure";

  constructor(private readonly config: AzureSpeechConfig) {}

  async assess(audio: PcmAudio, options?: { referenceText?: string }): Promise<PronunciationAssessmentResult> {
    const phrases = await this.recognise(audio, options?.referenceText ?? "");
    const words = toAssessedWords(phrases);
    const scores = aggregateScores(phrases, words);

    return {
      transcript: phrases.map((phrase) => phrase.DisplayText ?? "").filter(Boolean).join(" "),
      ...scores,
      words,
      provider: this.provider,
      language: this.config.language,
      modelVersion: null,
    };
  }

  private recognise(audio: PcmAudio, referenceText: string): Promise<AzurePhrase[]> {
    const format = sdk.AudioStreamFormat.getWaveFormatPCM(audio.sampleRate, 16, 1);
    const stream = sdk.AudioInputStream.createPushStream(format);
    const bytes = audio.samples;
    stream.write(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    stream.close();

    const speechConfig = sdk.SpeechConfig.fromSubscription(this.config.key, this.config.region);
    speechConfig.speechRecognitionLanguage = this.config.language;

    const assessment = new sdk.PronunciationAssessmentConfig(
      referenceText,
      sdk.PronunciationAssessmentGradingSystem.HundredMark,
      sdk.PronunciationAssessmentGranularity.Phoneme,
      false,
    );
    assessment.phonemeAlphabet = "IPA";
    assessment.enableProsodyAssessment = true;

    const recognizer = new sdk.SpeechRecognizer(speechConfig, sdk.AudioConfig.fromStreamInput(stream));
    assessment.applyTo(recognizer);

    const phrases: AzurePhrase[] = [];
    const timeoutMs = Math.max(MIN_TIMEOUT_MS, audio.durationSeconds * 3000);

    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error?: PronunciationAssessmentError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        recognizer.stopContinuousRecognitionAsync(
          () => recognizer.close(),
          () => recognizer.close(),
        );
        if (error) reject(error);
        else resolve(phrases);
      };

      const timer = setTimeout(
        () => finish(new PronunciationAssessmentError("PROVIDER_TIMEOUT", "Azure did not finish in time", true)),
        timeoutMs,
      );

      recognizer.recognized = (_sender, event) => {
        if (event.result.reason !== sdk.ResultReason.RecognizedSpeech) return;
        const json = event.result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult);
        if (json) phrases.push(JSON.parse(json) as AzurePhrase);
      };
      recognizer.canceled = (_sender, event) => {
        if (event.reason === sdk.CancellationReason.Error) {
          // Auth/quota problems will not fix themselves on retry; network ones may.
          const permanent =
            event.errorCode === sdk.CancellationErrorCode.AuthenticationFailure ||
            event.errorCode === sdk.CancellationErrorCode.BadRequestParameters ||
            event.errorCode === sdk.CancellationErrorCode.Forbidden;
          finish(new PronunciationAssessmentError("PROVIDER_ERROR", `Azure: ${sdk.CancellationErrorCode[event.errorCode]} ${event.errorDetails}`, !permanent));
        } else {
          finish();
        }
      };
      recognizer.sessionStopped = () => finish();
      recognizer.startContinuousRecognitionAsync(undefined, (error) =>
        finish(new PronunciationAssessmentError("PROVIDER_ERROR", `Azure could not start: ${error}`, true)),
      );
    });
  }
}

const stripPunctuation = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

/**
 * Azure's per-word list is lower case without punctuation; its DisplayText is
 * the readable sentence. Each scored word is matched, in order, to its token
 * in the display text so the UI can show "relax." where the learner said it.
 * A word that does not line up (e.g. "twenty" shown as "20") keeps its
 * recognised form.
 */
function toAssessedWords(phrases: AzurePhrase[]): AssessedWord[] {
  const words: AssessedWord[] = [];

  for (const phrase of phrases) {
    const best = phrase.NBest?.[0];
    if (phrase.RecognitionStatus !== "Success" || !best?.Words) continue;

    const displayTokens = (phrase.DisplayText ?? best.Display ?? "").split(/\s+/).filter(Boolean);
    let cursor = 0;

    for (const word of best.Words) {
      const target = stripPunctuation(word.Word);
      let display = word.Word;
      for (let look = cursor; look < Math.min(displayTokens.length, cursor + 3); look += 1) {
        if (stripPunctuation(displayTokens[look]) === target) {
          display = displayTokens[look];
          cursor = look + 1;
          break;
        }
      }

      words.push({
        word: word.Word.toLowerCase(),
        display,
        score: word.PronunciationAssessment?.AccuracyScore ?? null,
        errorType: word.PronunciationAssessment?.ErrorType ?? null,
        startTime: round(word.Offset / TICKS_PER_SECOND),
        endTime: round((word.Offset + word.Duration) / TICKS_PER_SECOND),
        phonemes: (word.Phonemes ?? []).map((phoneme) => ({
          phoneme: phoneme.Phoneme,
          score: phoneme.PronunciationAssessment?.AccuracyScore ?? null,
        })),
      });
    }
  }

  return words;
}

function aggregateScores(
  phrases: AzurePhrase[],
  words: AssessedWord[],
): Pick<PronunciationAssessmentResult, "overallScore" | "accuracyScore" | "fluencyScore" | "prosodyScore"> {
  const scored = words.filter((word) => word.errorType !== "Insertion" && word.score !== null);
  if (scored.length === 0) return { overallScore: null, accuracyScore: null, fluencyScore: null, prosodyScore: null };

  const accuracy = mean(scored.map((word) => word.score as number));

  const prosodyValues = phrases
    .map((phrase) => phrase.NBest?.[0]?.PronunciationAssessment?.ProsodyScore)
    .filter((value): value is number => typeof value === "number");
  const prosody = prosodyValues.length ? mean(prosodyValues) : null;

  // Share of the speaking span actually spent on correctly produced words.
  const span = words[words.length - 1].endTime - words[0].startTime;
  const spoken = words
    .filter((word) => word.errorType === null || word.errorType === "None")
    .reduce((sum, word) => sum + (word.endTime - word.startTime) + 0.01, 0);
  const fluency = span > 0 ? Math.min(100, (spoken / span) * 100) : null;

  // Unscripted weighting from Microsoft's sample: the weakest dimension
  // counts most.
  const parts = [accuracy, ...(prosody !== null ? [prosody] : []), ...(fluency !== null ? [fluency] : [])].sort((a, b) => a - b);
  const weights = parts.length === 3 ? [0.6, 0.2, 0.2] : parts.length === 2 ? [0.6, 0.4] : [1];
  const overall = parts.reduce((sum, value, index) => sum + value * weights[index], 0);

  return {
    overallScore: round(overall, 1),
    accuracyScore: round(accuracy, 1),
    fluencyScore: fluency === null ? null : round(fluency, 1),
    prosodyScore: prosody === null ? null : round(prosody, 1),
  };
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
