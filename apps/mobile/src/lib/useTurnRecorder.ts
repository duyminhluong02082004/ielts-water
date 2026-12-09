import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { useCallback, useEffect, useRef } from "react";
import { MIN_RECORDING_MS } from "./speaking";

export type Take = { uri: string; durationMs: number; startedAt: string; completedAt: string };

/**
 * How one answer ended: recorded (a usable take), denied (no microphone),
 * none (nothing usable — too short or the recorder failed), or cancelled
 * (the conductor stopped, e.g. the learner left or paused the test).
 */
export type TurnOutcome = { kind: "recorded"; take: Take } | { kind: "denied" } | { kind: "none" } | { kind: "cancelled" };

/** Asks for the microphone (the system dialog the first time). True when granted. */
export async function ensureMicPermission(): Promise<boolean> {
  const permission = await requestRecordingPermissionsAsync().catch(() => null);
  return Boolean(permission?.granted);
}

/** Below this level (dBFS) the learner counts as silent. Speech on a phone mic sits well above it. */
const SPEECH_DB = -38;
const METER_EVERY_MS = 200;

type Turn = {
  resolve: (outcome: TurnOutcome) => void;
  startedAt: string;
  timer: ReturnType<typeof setTimeout> | null;
  meter: ReturnType<typeof setInterval> | null;
  onSilence: (secondsLeft: number | null) => void;
  done: boolean;
};

/**
 * MOB-14 — a recorder the examiner's conductor drives one answer at a time:
 * `record()` resolves when the answer ends — the learner taps "done", the
 * part's limit is reached, or (when asked) a silence follows speech.
 * Reuses the app's recording format (AAC .m4a), so the upload helper is the
 * one the practice screens use.
 *
 * Each `record()` is a generation; `cancel()` ends the current one, also when
 * it is still waiting for the permission or the recorder to get ready, so a
 * cancelled answer can never start the microphone afterwards.
 */
export function useTurnRecorder() {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 250);
  const pending = useRef<Turn | null>(null);
  const generation = useRef(0);
  // Every record() call and every turn being wrapped up, so a caller can wait until they have all settled.
  const inflight = useRef<Promise<unknown>>(Promise.resolve());
  const track = useCallback(<T,>(work: Promise<T>): Promise<T> => {
    inflight.current = Promise.all([inflight.current, work.catch(() => undefined)]);
    return work;
  }, []);

  const playbackMode = useCallback(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined), []);

  /** Ends this turn (and only this turn): its timers, the recorder, and the promise. */
  const wrapUp = useCallback(
    async (turn: Turn, keep: boolean) => {
      if (turn.done) return;
      turn.done = true;
      if (turn.timer) clearTimeout(turn.timer);
      if (turn.meter) clearInterval(turn.meter);
      if (pending.current === turn) pending.current = null;
      turn.onSilence(null);
      // The recorder's own clock, not the last rendered value: an auto-stop runs from a timer.
      let durationMs = 0;
      try {
        durationMs = recorder.getStatus().durationMillis;
        await recorder.stop();
      } catch {
        // Not recording any more.
      }
      // Back to playback mode, so the examiner comes out of the loudspeaker, not the earpiece.
      await playbackMode();
      if (!keep) {
        turn.resolve({ kind: "cancelled" });
        return;
      }
      if (!recorder.uri || durationMs < MIN_RECORDING_MS) {
        turn.resolve({ kind: "none" });
        return;
      }
      turn.resolve({ kind: "recorded", take: { uri: recorder.uri, durationMs, startedAt: turn.startedAt, completedAt: new Date().toISOString() } });
    },
    [recorder, playbackMode],
  );

  const finishTurn = useCallback((turn: Turn, keep: boolean): Promise<void> => track(wrapUp(turn, keep)), [track, wrapUp]);

  /** Stops a recorder that was started for a generation that has since been cancelled. */
  const abandonStart = useCallback(async () => {
    try {
      await recorder.stop();
    } catch {
      // Never started.
    }
    await playbackMode();
  }, [recorder, playbackMode]);

  /**
   * Records one answer. `silenceStopMs` (when set) ends the answer after that long a quiet
   * once the learner has said something; `onSilence` is told the seconds left before that
   * (or null when they speak again).
   */
  const recordInner = useCallback(
    async (opts: { maxSeconds: number; silenceStopMs?: number; onSilence?: (secondsLeft: number | null) => void }): Promise<TurnOutcome> => {
      const mine = ++generation.current;
      if (pending.current) await finishTurn(pending.current, false);
      if (!(await ensureMicPermission())) return generation.current === mine ? { kind: "denied" } : { kind: "cancelled" };
      if (generation.current !== mine) return { kind: "cancelled" };
      try {
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        if (generation.current !== mine) {
          await playbackMode();
          return { kind: "cancelled" };
        }
        await recorder.prepareToRecordAsync();
        if (generation.current !== mine) {
          await abandonStart();
          return { kind: "cancelled" };
        }
        recorder.record();
      } catch {
        await abandonStart();
        return generation.current === mine ? { kind: "none" } : { kind: "cancelled" };
      }
      // Cancelled between record() and registering: stop what was started.
      if (generation.current !== mine) {
        await abandonStart();
        return { kind: "cancelled" };
      }
      return new Promise<TurnOutcome>((resolve) => {
        const onSilence = opts.onSilence ?? (() => undefined);
        const turn: Turn = { resolve, startedAt: new Date().toISOString(), timer: null, meter: null, onSilence, done: false };
        pending.current = turn;
        turn.timer = setTimeout(() => void finishTurn(turn, true), opts.maxSeconds * 1000);
        if (opts.silenceStopMs) {
          const silenceMs = opts.silenceStopMs;
          let heardSpeech = false;
          let quietSince: number | null = null;
          turn.meter = setInterval(() => {
            if (turn.done) return;
            let level: number | undefined;
            try {
              level = recorder.getStatus().metering;
            } catch {
              return;
            }
            if (level === undefined || level === null) return;
            if (level > SPEECH_DB) {
              heardSpeech = true;
              quietSince = null;
              onSilence(null);
            } else if (heardSpeech) {
              quietSince ??= Date.now();
              const quietFor = Date.now() - quietSince;
              // Warn for the last three seconds before stopping.
              if (quietFor >= silenceMs) void finishTurn(turn, true);
              else if (silenceMs - quietFor <= 3_000) onSilence(Math.max(1, Math.ceil((silenceMs - quietFor) / 1000)));
            }
          }, METER_EVERY_MS);
        }
      });
    },
    [recorder, finishTurn, abandonStart, playbackMode],
  );

  const record = useCallback((opts: Parameters<typeof recordInner>[0]) => track(recordInner(opts)), [track, recordInner]);

  /** The learner tapped "Tôi nói xong". */
  const stop = useCallback(() => {
    if (pending.current) void finishTurn(pending.current, true);
  }, [finishTurn]);

  /** Drops the take in progress (skip, repeat, pause, leaving) — also one still getting ready. */
  const cancel = useCallback(() => {
    generation.current += 1;
    if (pending.current) void finishTurn(pending.current, false);
  }, [finishTurn]);

  useEffect(() => cancel, [cancel]);

  /** Resolves once every answer started or being wrapped up has settled (e.g. before submitting). */
  const settled = useCallback(async () => {
    await inflight.current;
    // One more turn of the event loop, so whoever was waiting on a finished answer has queued its upload.
    await new Promise((resolve) => setTimeout(resolve, 30));
    await inflight.current;
  }, []);

  return { record, stop, cancel, settled, isRecording: state.isRecording, elapsedMs: state.durationMillis };
}
