"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  listAttempts,
  startAttempt,
  submitAttempt,
  updateAttempt,
  type AttemptMode,
} from "../api/attemptsClient";
import {
  listRecordings,
  uploadRecording,
  type SpeakingFailure,
  type SpeakingRecording,
} from "../api/speakingClient";
import type { Recording } from "./useAudioRecorder";

export type SessionLoad = "loading" | "ready" | "error";

const MAX_TIME_SPENT_SECONDS = 86_400;

/**
 * One Speaking session = one generic Attempt (skill SPEAKING) plus the
 * recordings saved against it. Signed-in learners only — the page gates on
 * that before mounting this.
 *
 * Opening a page never creates an attempt: an unfinished one for the same
 * lesson is resumed (with its saved recordings), otherwise the attempt is
 * created on the first save, so browsing a topic leaves no empty sessions.
 */
export function useSpeakingSession({
  lessonId,
  mode,
  enabled,
}: {
  lessonId: string;
  mode: AttemptMode;
  enabled: boolean;
}) {
  const [load, setLoad] = useState<SessionLoad>("loading");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<unknown>(null);
  const [recordings, setRecordings] = useState<Record<string, SpeakingRecording>>({});
  const attemptIdRef = useRef<string | null>(null);
  const creatingRef = useRef<Promise<string | null> | null>(null);
  // The attempt is only created on the first save, but the session began
  // when the learner first acted (started preparing or recording) — that is
  // the startedAt the attempt gets, so its time spent is the real practice.
  const firstActivityRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void (async () => {
      const open = await listAttempts({ skill: "SPEAKING", status: "IN_PROGRESS", limit: 100 });
      if (cancelled) return;
      if (!open.ok) {
        setLoad("error");
        return;
      }

      const existing = open.items.find((attempt) => attempt.contentRef.lessonId === lessonId);
      if (!existing) {
        setLoad("ready");
        return;
      }

      const saved = await listRecordings(existing.id);
      if (cancelled) return;
      attemptIdRef.current = existing.id;
      setAttemptId(existing.id);
      setStartedAt(existing.startedAt);
      setDraftState(existing.draftState);
      if (saved.ok) {
        setRecordings(Object.fromEntries(saved.data.map((recording) => [recording.questionKey, recording])));
      }
      setLoad("ready");
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, lessonId]);

  const markStarted = useCallback(() => {
    firstActivityRef.current ??= Date.now();
  }, []);

  const ensureAttempt = useCallback(async (): Promise<string | null> => {
    if (attemptIdRef.current) return attemptIdRef.current;
    // Two answers saved in quick succession must share one attempt.
    if (!creatingRef.current) {
      creatingRef.current = (async () => {
        const began = firstActivityRef.current;
        const created = await startAttempt({
          skill: "SPEAKING",
          mode,
          lessonId,
          ...(began ? { startedAt: new Date(began).toISOString() } : {}),
        });
        if (!created.ok) return null;
        attemptIdRef.current = created.attempt.id;
        setAttemptId(created.attempt.id);
        setStartedAt(created.attempt.startedAt);
        return created.attempt.id;
      })();
    }
    const id = await creatingRef.current;
    if (!id) creatingRef.current = null;
    return id;
  }, [lessonId, mode]);

  const saveRecording = useCallback(
    async (questionKey: string, recording: Recording): Promise<SpeakingFailure | null> => {
      const takeStarted = new Date(recording.startedAt).getTime();
      if (firstActivityRef.current === null || takeStarted < firstActivityRef.current) {
        firstActivityRef.current = takeStarted;
      }
      const id = await ensureAttempt();
      if (!id) return { kind: "network" };

      const saved = await uploadRecording({
        attemptId: id,
        questionKey,
        audio: recording.blob,
        durationMs: recording.durationMs,
        startedAt: recording.startedAt,
        completedAt: recording.completedAt,
      });
      if (!saved.ok) return saved.failure;
      setRecordings((current) => ({ ...current, [questionKey]: saved.data }));
      return null;
    },
    [ensureAttempt],
  );

  const saveDraft = useCallback(async (state: Record<string, unknown>) => {
    setDraftState(state);
    const id = attemptIdRef.current;
    if (id) await updateAttempt(id, { draftState: state });
  }, []);

  const finish = useCallback(
    async (questionOrder: string[]): Promise<{ ok: true; attemptId: string } | { ok: false }> => {
      const id = attemptIdRef.current;
      if (!id) return { ok: false };

      const responses = questionOrder
        .map((key, index) => ({ key, number: index + 1 }))
        .filter(({ key }) => recordings[key])
        .map(({ key, number }) => ({
          responseType: "AUDIO" as const,
          questionNumber: number,
          userAnswer: recordings[key].id,
        }));

      const elapsed = startedAt ? Math.round((Date.now() - new Date(startedAt).getTime()) / 1000) : 0;
      const result = await submitAttempt(id, {
        submittedAt: new Date().toISOString(),
        timeSpentSeconds: Math.min(Math.max(elapsed, 0), MAX_TIME_SPENT_SECONDS),
        responses,
      });
      return result.ok ? { ok: true, attemptId: id } : { ok: false };
    },
    [recordings, startedAt],
  );

  const abandon = useCallback(async () => {
    const id = attemptIdRef.current;
    if (id) await updateAttempt(id, { status: "ABANDONED" });
  }, []);

  return {
    load,
    attemptId,
    draftState,
    recordings,
    markStarted,
    ensureAttempt,
    saveRecording,
    saveDraft,
    finish,
    abandon,
  };
}
