"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeakingFailure } from "../api/speakingClient";
import { useAudioRecorder, type Recording } from "./useAudioRecorder";

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * Capture (useAudioRecorder) plus saving the take. A failed save keeps the
 * recording in memory so "Thử lưu lại" can send the same audio again — the
 * learner never has to repeat an answer because the network dropped.
 */
export function useAnswerRecorder({
  maxDurationMs,
  save,
  autoSave = false,
  silenceStopMs,
  onLevel,
}: {
  maxDurationMs: number;
  save: (recording: Recording) => Promise<SpeakingFailure | null>;
  autoSave?: boolean;
  silenceStopMs?: number;
  onLevel?: (level: number) => void;
}) {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveFailure, setSaveFailure] = useState<SpeakingFailure | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const persist = useCallback(async (recording: Recording) => {
    setSaveState("saving");
    setSaveFailure(null);
    const failure = await saveRef.current(recording);
    if (failure) {
      setSaveFailure(failure);
      setSaveState("failed");
    } else {
      setSaveState("saved");
    }
  }, []);

  const onRecorded = useCallback(
    (recording: Recording) => {
      if (autoSave) void persist(recording);
    },
    [autoSave, persist],
  );

  const recorder = useAudioRecorder({ maxDurationMs, onRecorded, silenceStopMs, onLevel });

  const start = useCallback(async () => {
    setSaveState("idle");
    setSaveFailure(null);
    await recorder.start();
  }, [recorder]);

  const reset = useCallback(() => {
    recorder.reset();
    setSaveState("idle");
    setSaveFailure(null);
  }, [recorder]);

  const saveNow = useCallback(() => {
    if (recorder.recording) void persist(recorder.recording);
  }, [persist, recorder.recording]);

  return { ...recorder, start, reset, saveState, saveFailure, saveNow, maxDurationMs };
}

export type AnswerRecorder = ReturnType<typeof useAnswerRecorder>;
