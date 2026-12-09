import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, Stack, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Owl, type OwlPose } from "../../../components/Owl";
import { Button, Card, Loading, Notice } from "../../../components/ui";
import { confirmAction, tell } from "../../../lib/confirm";
import {
  abandonAttempt,
  askExaminerFollowUp,
  examinerLineSpeechUrl,
  examinerTurnSpeechUrl,
  findOpenAttempt,
  FOLLOW_UP_SUFFIX,
  getExaminerScript,
  listAttemptRecordings,
  readLineIndex,
  saveAttemptDraft,
  startExaminerAttempt,
  submitExaminerAttempt,
  type ExaminerAskLine,
  type ExaminerLine,
  type ExaminerScript,
} from "../../../lib/examiner";
import { recordingErrorMessage, uploadRecording, type SpeakingRecording } from "../../../lib/speaking";
import { colors, radius, space, type } from "../../../lib/theme";
import { useExamKeepAwake } from "../../../lib/useExamKeepAwake";
import { useExaminerVoice } from "../../../lib/useExaminerVoice";
import { ensureMicPermission, useTurnRecorder, type Take } from "../../../lib/useTurnRecorder";

type Phase =
  | { kind: "idle" }
  | { kind: "examiner"; text: string }
  | { kind: "preparing"; secondsLeft: number }
  | { kind: "listening"; maxSeconds: number; prompt: string; canRepeat: boolean }
  | { kind: "thinking" }
  | { kind: "saving" }
  | { kind: "save-failed"; message: string }
  | { kind: "finishing" }
  | { kind: "finish-failed" };

type Answer = { kind: "recorded"; take: Take } | { kind: "repeat" } | { kind: "skip" } | { kind: "none" } | { kind: "denied" } | { kind: "cancelled" };
type Banner = { text: string; settings?: boolean };

// How long a silence ends an answer, once the learner has said something.
// Generous on purpose: people stop to think mid-answer, and being cut off
// is far worse than waiting a few seconds more (the same numbers as the website).
const SILENCE_STOP_MS: Record<1 | 2 | 3, number> = { 1: 5_000, 2: 7_000, 3: 5_500 };
const AUTO_STOP_KEY = "iw.examiner.autoStop";
const PART_LABEL: Record<1 | 2 | 3, string> = { 1: "Part 1", 2: "Part 2", 3: "Part 3" };

const clock = (totalSeconds: number) => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * MOB-14 — the Speaking mock test with the AI examiner (the website's
 * "Giám khảo AI"): the examiner speaks each question, the learner answers by
 * voice, and at fixed points the examiner asks a follow-up built on what was
 * just said. Part 2 gives the cue card, a minute to prepare and up to two
 * minutes to speak. Every answer is uploaded as it is given, so leaving the
 * app or the screen never loses a saved answer, and the session can be
 * resumed from the lobby.
 */
export default function ExaminerRoomScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const navigation = useNavigation();
  const [load, setLoad] = useState<"loading" | "ready" | "error" | "hidden">("loading");
  const [script, setScript] = useState<ExaminerScript | null>(null);
  const [recordings, setRecordings] = useState<Record<string, SpeakingRecording>>({});
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  // MOB-17: the screen stays on while the examiner room is running (not when paused or finishing).
  useExamKeepAwake(started && phase.kind !== "finishing" && phase.kind !== "finish-failed");
  const [lineIndex, setLineIndex] = useState(0);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [captions, setCaptions] = useState(true);
  const [autoStop, setAutoStop] = useState(true);
  const [silenceLeft, setSilenceLeft] = useState<number | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const attemptRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const recordingsRef = useRef<Record<string, SpeakingRecording>>({});
  const lineRef = useRef(0);
  const creatingRef = useRef<Promise<string | null> | null>(null);
  const permissionRef = useRef(false);
  const restartingRef = useRef(false);
  // Every upload in flight, so submitting or abandoning can wait for it (a late upload would meet a closed attempt).
  const savingRef = useRef<Promise<void>>(Promise.resolve());
  const [restarting, setRestarting] = useState(false);
  // Set the moment Nộp / Bỏ / Tiếp tục is chosen, until the outcome is known: nothing else may start meanwhile.
  const endingRef = useRef(false);
  const [ending, setEnding] = useState<null | "saving" | "abandoning">(null);
  const mountedRef = useRef(true);
  const runRef = useRef(0);
  const startedRef = useRef(false);
  const leavingRef = useRef(false);
  const actionRef = useRef<((action: "repeat" | "skip") => void) | null>(null);
  const skipPrepRef = useRef<(() => void) | null>(null);
  const retryRef = useRef<((retry: boolean) => void) | null>(null);
  const autoStopRef = useRef(true);

  const voice = useExaminerVoice(script?.voiceAvailable ?? false);
  const recorder = useTurnRecorder();
  const voiceRef = useRef(voice);
  const recorderRef = useRef(recorder);
  useEffect(() => {
    voiceRef.current = voice;
    recorderRef.current = recorder;
    autoStopRef.current = autoStop;
    startedRef.current = started;
  });

  useEffect(() => {
    void AsyncStorage.getItem(AUTO_STOP_KEY)
      .then((value) => {
        if (value === "off") setAutoStop(false);
      })
      .catch(() => undefined);
  }, []);

  // ---- loading: the script, and an unfinished session of this test to resume ----------------------

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    void (async () => {
      const loaded = await getExaminerScript(slug);
      if (cancelled) return;
      if (!loaded.ok) {
        setLoad(loaded.failure.kind === "http" && (loaded.failure.status === 404 || loaded.failure.status === 410) ? "hidden" : "error");
        return;
      }
      const open = await findOpenAttempt(loaded.data.lessonId);
      if (cancelled) return;
      if (!open.ok) {
        setLoad("error");
        return;
      }
      if (open.attempt) {
        const saved = await listAttemptRecordings(open.attempt.id);
        if (cancelled) return;
        if (!saved.ok) {
          setLoad("error");
          return;
        }
        attemptRef.current = open.attempt.id;
        startedAtRef.current = new Date(open.attempt.startedAt).getTime();
        const map = Object.fromEntries(saved.data.map((recording) => [recording.questionKey, recording]));
        recordingsRef.current = map;
        setRecordings(map);
        setResumeAt(readLineIndex(open.attempt.draftState, loaded.data.lines.length) ?? 0);
      }
      setScript(loaded.data);
      setLoad("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, retryTick]);

  const lines = useMemo(() => script?.lines ?? [], [script]);
  const askLines = useMemo(() => lines.filter((line): line is ExaminerAskLine => line.kind === "ask"), [lines]);
  const current: ExaminerLine | undefined = lines[lineIndex];
  const currentPart = (current && current.part !== 0 ? current.part : (lines.slice(0, lineIndex + 1).reverse().find((line) => line.part !== 0)?.part ?? 1)) as 1 | 2 | 3;
  const answered = askLines.filter((line) => recordings[line.questionKey]).length;

  // ---- one answer -----------------------------------------------------------------------------

  const listen = useCallback(async (part: 1 | 2 | 3, maxSeconds: number, prompt: string, canRepeat: boolean): Promise<Answer> => {
    setPhase({ kind: "listening", maxSeconds, prompt, canRepeat });
    setSilenceLeft(null);
    const userAction = new Promise<{ action: "repeat" | "skip" }>((resolve) => {
      actionRef.current = (action) => resolve({ action });
    });
    const recorded = recorderRef.current
      .record({
        maxSeconds,
        silenceStopMs: autoStopRef.current ? SILENCE_STOP_MS[part] : undefined,
        onSilence: setSilenceLeft,
      })
      .then((outcome) => ({ outcome }));
    const first = await Promise.race([recorded, userAction]);
    actionRef.current = null;
    setSilenceLeft(null);
    if ("action" in first) {
      recorderRef.current.cancel();
      await recorded;
      return { kind: first.action };
    }
    const outcome = first.outcome;
    return outcome.kind === "recorded" ? { kind: "recorded", take: outcome.take } : { kind: outcome.kind };
  }, []);

  const track = useCallback(<T,>(upload: Promise<T>): Promise<T> => {
    const settled = upload.then(
      () => undefined,
      () => undefined,
    );
    savingRef.current = Promise.all([savingRef.current, settled]).then(() => undefined);
    return upload;
  }, []);

  /** An answer finished just as the test was paused: it is still uploaded, and the learner is told if that fails. */
  const saveAfterPause = useCallback(
    async (questionKey: string, take: Take) => {
      const attemptId = attemptRef.current;
      if (!attemptId) return;
      const uploaded = await track(uploadRecording({ attemptId, questionKey, ...take }));
      if (uploaded.ok) {
        recordingsRef.current = { ...recordingsRef.current, [questionKey]: uploaded.data };
        setRecordings(recordingsRef.current);
      } else if (mountedRef.current) {
        setBanner({ text: "Câu trả lời vừa rồi chưa lưu được vì mạng. Khi tiếp tục, giám khảo sẽ hỏi lại câu đó." });
      }
    },
    [track],
  );

  /** Uploads one answer; on failure asks whether to try again. Resolves true when saved. */
  const save = useCallback(async (run: number, questionKey: string, take: Take): Promise<boolean> => {
    for (;;) {
      if (runRef.current !== run) return false;
      setPhase({ kind: "saving" });
      const attemptId = attemptRef.current;
      let failure = "Chưa có phiên thi.";
      if (attemptId) {
        const uploaded = await track(uploadRecording({ attemptId, questionKey, ...take }));
        if (uploaded.ok) {
          recordingsRef.current = { ...recordingsRef.current, [questionKey]: uploaded.data };
          setRecordings(recordingsRef.current);
          return true;
        }
        failure = recordingErrorMessage(uploaded);
      }
      if (runRef.current !== run) {
        // Paused while uploading: say so rather than losing the answer silently.
        if (mountedRef.current) setBanner({ text: "Câu trả lời vừa rồi chưa lưu được. Khi tiếp tục, giám khảo sẽ hỏi lại câu đó." });
        return false;
      }
      setPhase({ kind: "save-failed", message: failure });
      const retry = await new Promise<boolean>((resolve) => {
        retryRef.current = resolve;
      });
      retryRef.current = null;
      if (!retry) return false;
    }
  }, [track]);

  /** Ask (or re-ask), listen, save. Resolves true when an answer was saved. */
  const answerQuestion = useCallback(
    async (run: number, part: 1 | 2 | 3, key: string, speak: () => Promise<void>, maxSeconds: number, prompt: string, canRepeat = true): Promise<boolean> => {
      let unheard = 0;
      for (;;) {
        await speak();
        if (runRef.current !== run) return false;
        const answer = await listen(part, maxSeconds, prompt, canRepeat);
        if (runRef.current !== run) {
          if (answer.kind === "recorded") void saveAfterPause(key, answer.take);
          return false;
        }
        if (answer.kind === "cancelled") return false;
        if (answer.kind === "repeat") continue;
        if (answer.kind === "skip") return false;
        if (answer.kind === "denied") {
          // Nothing can go on without the microphone: stop, explain, let them resume.
          runRef.current += 1;
          setStarted(false);
          setPhase({ kind: "idle" });
          if (attemptRef.current) setResumeAt(lineRef.current);
          setBanner({ text: "Bạn chưa cho phép dùng micro nên bài thi tạm dừng. Hãy bật micro cho app trong Cài đặt, rồi quay lại bấm “Tiếp tục bài thi”.", settings: true });
          return false;
        }
        if (answer.kind === "none") {
          unheard += 1;
          if (unheard >= 3) {
            setBanner({ text: "Mình không ghi được câu trả lời này nên chuyển sang câu tiếp theo. Hãy kiểm tra micro rồi thử lại ở câu sau nhé." });
            return false;
          }
          setBanner({ text: "Mình chưa nghe rõ câu trả lời (bản ghi quá ngắn). Bạn trả lời lại nhé — hoặc bấm “Bỏ qua câu này”." });
          continue;
        }
        setBanner(null);
        return save(run, key, answer.take);
      }
    },
    [listen, save, saveAfterPause],
  );

  const prepare = useCallback((seconds: number, run: number) => {
    return new Promise<void>((resolve) => {
      let left = seconds;
      setPhase({ kind: "preparing", secondsLeft: left });
      const done = () => {
        clearInterval(timer);
        skipPrepRef.current = null;
        resolve();
      };
      const timer = setInterval(() => {
        left -= 1;
        if (runRef.current !== run || left <= 0) done();
        else setPhase({ kind: "preparing", secondsLeft: left });
      }, 1000);
      skipPrepRef.current = done;
    });
  }, []);

  /** Submits what has been answered, retrying on a network failure until the learner gives up. */
  const finish = useCallback(
    async (run: number) => {
      const attemptId = attemptRef.current;
      if (!attemptId) return;
      startedRef.current = true;
      setStarted(true);
      setPhase({ kind: "finishing" });
      const order = askLines.flatMap((line) => [line.questionKey, `${line.questionKey}${FOLLOW_UP_SUFFIX}`]);
      for (;;) {
        if (runRef.current !== run) return;
        const elapsed = startedAtRef.current ? (Date.now() - startedAtRef.current) / 1000 : 0;
        const result = await submitExaminerAttempt(attemptId, order, recordingsRef.current, elapsed);
        if (result.ok) {
          if (runRef.current !== run || !mountedRef.current) {
            // Submitted, but the learner paused or left meanwhile: no navigation behind their back.
            if (mountedRef.current) {
              attemptRef.current = null;
              startedAtRef.current = null;
              recordingsRef.current = {};
              setRecordings({});
              setResumeAt(null);
              setBanner({ text: "Bài thi đã được nộp. Bạn có thể xem lại trong “Lịch sử Speaking”." });
            }
            return;
          }
          leavingRef.current = true;
          voiceRef.current.clearTurnFiles();
          router.replace({ pathname: "/speaking/session/[attemptId]", params: { attemptId } });
          return;
        }
        // Paused or left while the request was out: nothing here may touch the screen any more.
        if (runRef.current !== run) return;
        setPhase({ kind: "finish-failed" });
        const retry = await new Promise<boolean>((resolve) => {
          retryRef.current = resolve;
        });
        retryRef.current = null;
        if (!retry) {
          if (runRef.current !== run) return;
          setStarted(false);
          setPhase({ kind: "idle" });
          setResumeAt(lineRef.current);
          return;
        }
      }
    },
    [askLines],
  );

  // ---- the conductor: one sequential run of the script ------------------------------------------

  /** One attempt per test: taps that arrive together share the one request. */
  const ensureAttempt = useCallback(async (): Promise<string | null> => {
    if (attemptRef.current) return attemptRef.current;
    if (!script) return null;
    if (!creatingRef.current) {
      creatingRef.current = (async () => {
        const created = await startExaminerAttempt(script.lessonId);
        if (!created.ok) return null;
        attemptRef.current = created.data.id;
        startedAtRef.current = Date.now();
        return created.data.id;
      })().finally(() => {
        creatingRef.current = null;
      });
    }
    return creatingRef.current;
  }, [script]);

  const run = useCallback(
    async (from: number) => {
      if (!script) return;
      const token = ++runRef.current;
      const alive = () => runRef.current === token;
      const attemptId = await ensureAttempt();
      if (!attemptId) {
        if (alive()) {
          setBanner({ text: "Không bắt đầu được bài thi. Kiểm tra mạng rồi thử lại." });
          startedRef.current = false;
          setStarted(false);
        }
        return;
      }
      if (!alive()) {
        // The learner left while the session was being created: do not leave an empty one behind.
        if (!mountedRef.current && Object.keys(recordingsRef.current).length === 0) {
          attemptRef.current = null;
          void abandonAttempt(attemptId);
        }
        return;
      }
      const speechFor = (line: ExaminerLine) => examinerLineSpeechUrl(script.test.slug, line.id);

      for (let index = from; index < script.lines.length; index += 1) {
        if (!alive()) return;
        const line = script.lines[index];
        lineRef.current = index;
        setLineIndex(index);
        const next = script.lines[index + 1];
        if (next) voiceRef.current.prefetch(speechFor(next), next.text);

        if (line.kind === "say") {
          setPhase({ kind: "examiner", text: line.text });
          await voiceRef.current.say(speechFor(line), line.text);
          continue;
        }

        void saveAttemptDraft(attemptId, { lineIndex: index });

        // An answer already saved (a resumed session) is not asked again.
        let saved = Boolean(recordingsRef.current[line.questionKey]);
        if (!saved) {
          if (line.part === 2) {
            // The cue card: read it out, give the minute, then the two minutes.
            setPhase({ kind: "examiner", text: line.text });
            await voiceRef.current.say(speechFor(line), line.text);
            if (!alive()) return;
            await prepare(line.preparationSeconds ?? 60, token);
            if (!alive()) return;
            saved = await answerQuestion(token, 2, line.questionKey, async () => undefined, line.maxAnswerSeconds, "Bắt đầu nói về chủ đề trên thẻ — tối đa 2 phút.", false);
          } else {
            saved = await answerQuestion(
              token,
              line.part,
              line.questionKey,
              async () => {
                setPhase({ kind: "examiner", text: line.text });
                await voiceRef.current.say(speechFor(line), line.text);
              },
              line.maxAnswerSeconds,
              line.text,
            );
          }
          if (!alive()) return;
        }

        const followUpKey = `${line.questionKey}${FOLLOW_UP_SUFFIX}`;
        if (line.followUp && saved && !recordingsRef.current[followUpKey]) {
          setPhase({ kind: "thinking" });
          // A short "I see." covers the wait, the way an examiner would. The phone has no
          // live transcript, so the server uses its own transcript of the uploaded answer.
          const filler = script.fillers.length ? script.fillers[index % script.fillers.length] : null;
          const [turn] = await Promise.all([
            askExaminerFollowUp(attemptId, { questionKey: line.questionKey }),
            filler ? voiceRef.current.say(speechFor(filler), filler.text) : Promise.resolve(),
          ]);
          if (!alive()) return;
          if (turn.ok) {
            const turnUrl = examinerTurnSpeechUrl(attemptId, turn.data.key);
            await answerQuestion(
              token,
              line.part,
              turn.data.key,
              async () => {
                setPhase({ kind: "examiner", text: turn.data.questionText });
                await voiceRef.current.say(turnUrl, turn.data.questionText);
              },
              turn.data.maxAnswerSeconds,
              turn.data.questionText,
            );
            if (!alive()) return;
          }
        }
      }

      if (!alive()) return;
      await finish(token);
    },
    [script, ensureAttempt, answerQuestion, prepare, finish],
  );

  // ---- pausing, leaving, ending -------------------------------------------------------------------

  /** Stops the conductor, the voice and the microphone; saved answers stay saved. */
  const suspend = useCallback(() => {
    runRef.current += 1;
    voiceRef.current.stop();
    recorderRef.current.cancel();
    skipPrepRef.current?.();
    retryRef.current?.(false);
    actionRef.current = null;
    startedRef.current = false;
    if (attemptRef.current) setResumeAt(lineRef.current);
    setStarted(false);
    setPhase({ kind: "idle" });
    setSilenceLeft(null);
  }, []);

  // Leaving the app mid-test pauses it (the microphone permission prompt only makes the app "inactive").
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background" && startedRef.current && !leavingRef.current) {
        suspend();
        setBanner({ text: "Bài thi đã tạm dừng vì bạn rời app. Các câu đã trả lời đều được lưu; câu đang trả lời dở sẽ được hỏi lại khi bạn bấm “Tiếp tục bài thi”." });
      }
    });
    return () => subscription.remove();
  }, [suspend]);

  // Going back (the header, the swipe, the phone's back key) mid-test asks first.
  useEffect(() => {
    return navigation.addListener("beforeRemove", (event) => {
      if (leavingRef.current || !startedRef.current) return;
      event.preventDefault();
      confirmAction(
        {
          title: "Rời phòng thi?",
          message: "Các câu đã trả lời đã được lưu — bạn có thể vào lại để làm tiếp. Câu đang trả lời dở sẽ không được giữ.",
          confirmLabel: "Rời phòng thi",
          cancelLabel: "Ở lại",
          destructive: true,
        },
        () => {
          leavingRef.current = true;
          suspend();
          navigation.dispatch(event.data.action);
        },
      );
    });
  }, [navigation, suspend]);

  // Leaving for good stops the conductor.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runRef.current += 1;
    };
  }, []);

  const begin = async (from: number) => {
    if (startedRef.current || permissionRef.current || endingRef.current) return;
    // The microphone is asked for here, before the conductor starts: the system dialog can send the
    // app to the background on Android, which must not look like the learner leaving.
    permissionRef.current = true;
    const granted = await ensureMicPermission();
    permissionRef.current = false;
    if (!granted) {
      setBanner({ text: "Bạn chưa cho phép dùng micro nên chưa thể thi nói. Hãy bật micro cho app trong Cài đặt, rồi quay lại bấm nút bắt đầu.", settings: true });
      return;
    }
    if (startedRef.current || !mountedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    setBanner(null);
    void run(from);
  };

  const restart = () => {
    confirmAction(
      { title: "Làm lại từ đầu?", message: "Bài thi đang làm dở sẽ bị bỏ và bạn bắt đầu một bài mới.", confirmLabel: "Làm lại", destructive: true },
      () => {
        if (restartingRef.current || endingRef.current) return;
        restartingRef.current = true;
        setRestarting(true);
        void (async () => {
          const previous = attemptRef.current;
          // The old attempt is gone before the new one is created, so two never exist together.
          await savingRef.current;
          const abandoned = previous ? await abandonAttempt(previous) : null;
          restartingRef.current = false;
          setRestarting(false);
          if (abandoned && !abandoned.ok) {
            setBanner({ text: "Chưa bỏ được bài thi cũ nên chưa thể làm lại. Kiểm tra mạng rồi thử lại." });
            return;
          }
          voiceRef.current.clearTurnFiles();
          attemptRef.current = null;
          startedAtRef.current = null;
          recordingsRef.current = {};
          setRecordings({});
          setResumeAt(null);
          void begin(0);
        })();
      },
    );
  };

  /**
   * Pauses the test first (the recording is dropped, the voice stops, no line advances), then asks.
   * "Tiếp tục thi" resumes at the current line, asking it again; Nộp and Bỏ wait for any upload in flight.
   */
  const endTest = () => {
    suspend();
    const endEnding = () => {
      endingRef.current = false;
      setEnding(null);
    };
    /** Waits for the answer being wrapped up and every upload in flight; false when something else got in first. */
    const settleAnswers = async (): Promise<boolean> => {
      if (endingRef.current) return false;
      endingRef.current = true;
      setEnding("saving");
      await recorderRef.current.settled();
      await savingRef.current;
      return true;
    };
    const resume = async () => {
      if (!(await settleAnswers())) return;
      // The last answer is saved before the question is asked again.
      endEnding();
      void begin(lineRef.current);
    };
    const submit = async () => {
      if (!(await settleAnswers())) return;
      // Decided now, after the wait, not when the dialog opened.
      if (Object.keys(recordingsRef.current).length === 0) {
        endEnding();
        tell("Chưa có câu trả lời nào để nộp", "Bạn có thể tiếp tục thi hoặc bỏ bài thi.");
        return;
      }
      // finish() takes over with its own "đang nộp bài" screen.
      endEnding();
      void finish(runRef.current);
    };
    const abandon = async () => {
      if (!(await settleAnswers())) return;
      setEnding("abandoning");
      if (attemptRef.current) {
        const abandoned = await abandonAttempt(attemptRef.current);
        if (!abandoned.ok) {
          endEnding();
          if (mountedRef.current) setBanner({ text: "Chưa bỏ được bài thi. Kiểm tra mạng rồi thử lại." });
          return;
        }
      }
      voiceRef.current.clearTurnFiles();
      if (!mountedRef.current) return;
      leavingRef.current = true;
      router.back();
    };
    if (Platform.OS === "web") {
      if (window.confirm("Nộp những câu đã trả lời để xem lại và chấm? (Chọn Huỷ để chọn bỏ bài thi hoặc quay lại.)")) void submit();
      else if (window.confirm("Bỏ bài thi này? (Chọn Huỷ để tiếp tục thi.)")) void abandon();
      else void resume();
      return;
    }
    Alert.alert(
      "Kết thúc bài thi?",
      "Bài thi đang tạm dừng. Bạn có thể nộp những câu đã trả lời để xem lại và chấm, bỏ bài thi, hoặc tiếp tục (giám khảo sẽ hỏi lại câu hiện tại).",
      [
        { text: "Tiếp tục thi", style: "cancel", onPress: () => void resume() },
        { text: "Nộp các câu đã làm", onPress: () => void submit() },
        { text: "Bỏ bài thi", style: "destructive", onPress: () => void abandon() },
      ],
      { cancelable: false },
    );
  };

  const toggleAutoStop = () => {
    const next = !autoStop;
    setAutoStop(next);
    void AsyncStorage.setItem(AUTO_STOP_KEY, next ? "on" : "off").catch(() => undefined);
  };

  // ---- view -----------------------------------------------------------------------------------------

  if (load === "loading") {
    return (
      <Shell>
        <Loading label="Đang chuẩn bị phòng thi…" />
      </Shell>
    );
  }
  if (load === "hidden") {
    return (
      <Shell>
        <View style={{ padding: space.md }}>
          <Notice>Đề thi này hiện chưa có. Bạn có thể chọn đề khác.</Notice>
        </View>
      </Shell>
    );
  }
  if (load === "error" || !script) {
    return (
      <Shell>
        <View style={{ padding: space.md, gap: space.sm }}>
          <Notice tone="danger">Không mở được phòng thi. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => {
              setLoad("loading");
              setRetryTick((value) => value + 1);
            }} />
        </View>
      </Shell>
    );
  }

  if (ending) {
    return (
      <Shell>
        <Loading label={ending === "saving" ? "Đang lưu câu trả lời cuối…" : "Đang bỏ bài thi…"} />
      </Shell>
    );
  }

  if (!started) {
    return (
      <Shell>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={{ alignItems: "center" }}>
            <Owl size={88} pose="idle" />
          </View>
          <View style={{ gap: 4 }}>
            <Text style={type.eyebrow}>{script.test.title}</Text>
            <Text style={type.title}>Giám khảo Owl đã sẵn sàng</Text>
          </View>
          <Card>
            <Text style={styles.rule}>• Giám khảo hỏi bằng giọng nói, bạn trả lời bằng giọng nói — như thi thật.</Text>
            <Text style={styles.rule}>• Giám khảo nói xong là đến lượt bạn. Bạn cứ thoải mái dừng lại suy nghĩ; chỉ khi im lặng vài giây app mới tự dừng ghi (và báo trước), hoặc bạn bấm “Tôi nói xong”.</Text>
            <Text style={styles.rule}>• Giám khảo sẽ hỏi thêm dựa trên chính câu bạn vừa nói.</Text>
            <Text style={styles.rule}>• Part 2: xem cue card, 1 phút chuẩn bị, rồi nói tối đa 2 phút. Cả bài khoảng 12–15 phút.</Text>
            <Text style={styles.rule}>• Dùng tai nghe để micro không thu lại giọng giám khảo, và đừng khoá màn hình khi đang thi.</Text>
            <Text style={styles.rule}>• Mỗi câu được lưu ngay khi bạn trả lời xong. Nếu thoát ra, bạn có thể vào lại để làm tiếp.</Text>
          </Card>
          {!script.voiceAvailable ? <Text style={type.small}>Giọng giám khảo đang dùng giọng đọc của điện thoại.</Text> : null}
          {banner ? <BannerBox banner={banner} /> : null}
          {resumeAt !== null ? (
            <>
              <Button label={`Tiếp tục bài thi (${answered}/${askLines.length} câu)`} onPress={() => void begin(resumeAt)} disabled={restarting} />
              <Button label="Làm lại từ đầu" variant="secondary" loading={restarting} onPress={restart} />
            </>
          ) : (
            <Button label="Bắt đầu thi với giám khảo" disabled={restarting} onPress={() => void begin(0)} />
          )}
        </ScrollView>
      </Shell>
    );
  }

  const pose: OwlPose = phase.kind === "examiner" || phase.kind === "finishing" ? "happy" : phase.kind === "listening" ? "idle" : "thinking";
  const cue = script.cueCard;
  const showCue = cue && current?.kind === "ask" && current.part === 2;
  const listening = phase.kind === "listening";
  const recording = listening && recorder.isRecording;

  return (
    <Shell>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.parts}>
          {([1, 2, 3] as const).map((part) => (
            <View key={part} style={[styles.part, part === currentPart && styles.partActive, part < currentPart && styles.partDone]}>
              <Text style={[styles.partText, (part === currentPart || part < currentPart) && { color: "#fff" }]}>{PART_LABEL[part]}</Text>
            </View>
          ))}
          <Text style={styles.count}>
            {answered}/{askLines.length} câu
          </Text>
        </View>

        <View style={styles.stage} accessibilityLiveRegion="polite">
          <Owl size={84} pose={pose} animated={voice.speaking || phase.kind === "thinking"} />
          <Text style={styles.status}>{statusText(phase)}</Text>
          {captions && phase.kind === "examiner" ? <Text style={styles.caption}>“{phase.text}”</Text> : null}
          {captions && phase.kind === "listening" && phase.canRepeat ? <Text style={styles.captionMuted}>{phase.prompt}</Text> : null}
        </View>

        {showCue ? (
          <Card tone="brand">
            <Text style={type.eyebrow}>Part 2 · Cue card</Text>
            <Text style={styles.cueTitle}>{cue.questionText}</Text>
            <Text style={styles.cueSay}>You should say:</Text>
            {cue.points.map((point) => (
              <Text key={point} style={type.body}>
                • {point}
              </Text>
            ))}
            {cue.closing ? <Text style={[type.body, { color: colors.text }]}>{cue.closing}</Text> : null}
            {phase.kind === "preparing" ? (
              <View style={styles.prep}>
                <Text style={styles.prepTime}>{clock(phase.secondsLeft)}</Text>
                <Text style={[type.small, { textAlign: "center" }]}>Thời gian chuẩn bị — bạn có thể ghi chú ra giấy.</Text>
                <Button label="Tôi đã sẵn sàng" variant="secondary" onPress={() => skipPrepRef.current?.()} />
              </View>
            ) : null}
          </Card>
        ) : null}

        {phase.kind === "listening" ? (
          <Card>
            <View style={styles.liveRow}>
              <View style={[styles.liveDot, !recording && { backgroundColor: colors.textFaint }]} />
              <Text style={styles.liveText}>{recording ? "Đến lượt bạn — đang ghi âm" : "Đang bật micro…"}</Text>
            </View>
            <Text style={styles.timer}>
              {clock(recorder.elapsedMs / 1000)} / {clock(phase.maxSeconds)}
            </Text>
            {silenceLeft !== null ? <Text style={styles.silence}>Bạn vẫn đang trả lời? Cứ nói tiếp — app tự dừng sau {silenceLeft} giây.</Text> : null}
            <Button label="Tôi nói xong" disabled={!recording} onPress={recorder.stop} />
            <View style={styles.row}>
              {phase.canRepeat ? (
                <View style={{ flex: 1 }}>
                  <Button label="Nhắc lại câu hỏi" variant="secondary" disabled={!recording} onPress={() => actionRef.current?.("repeat")} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button label="Bỏ qua câu này" variant="secondary" disabled={!recording} onPress={() => actionRef.current?.("skip")} />
              </View>
            </View>
          </Card>
        ) : null}

        {phase.kind === "save-failed" || phase.kind === "finish-failed" ? (
          <Card>
            <Text style={styles.warn}>
              {phase.kind === "save-failed" ? `Chưa lưu được câu trả lời. ${phase.message}` : "Chưa nộp được bài thi."} Kiểm tra mạng rồi thử lại.
            </Text>
            <Button label="Thử lại" onPress={() => retryRef.current?.(true)} />
            <Button label={phase.kind === "save-failed" ? "Bỏ qua câu này" : "Dừng ở đây"} variant="secondary" onPress={() => retryRef.current?.(false)} />
          </Card>
        ) : null}

        {banner ? <BannerBox banner={banner} /> : null}

        <View style={styles.tools}>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: autoStop }} onPress={toggleAutoStop} style={styles.tool}>
            <Text style={styles.toolText}>Tự dừng khi im lặng: {autoStop ? "Bật" : "Tắt"}</Text>
          </Pressable>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: captions }} onPress={() => setCaptions((value) => !value)} style={styles.tool}>
            <Text style={styles.toolText}>{captions ? "Ẩn phụ đề" : "Hiện phụ đề"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={phase.kind === "finishing"} onPress={endTest} style={[styles.tool, styles.toolDanger, phase.kind === "finishing" && { opacity: 0.5 }]}>
            <Text style={[styles.toolText, { color: colors.danger }]}>Kết thúc bài thi</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Shell>
  );
}

function BannerBox({ banner }: { banner: Banner }) {
  return (
    <View style={{ gap: 6 }}>
      <Notice tone="danger">{banner.text}</Notice>
      {banner.settings ? <Button label="Mở Cài đặt" variant="secondary" onPress={() => void Linking.openSettings()} /> : null}
    </View>
  );
}

function statusText(phase: Phase): string {
  switch (phase.kind) {
    case "examiner":
      return "Giám khảo đang nói…";
    case "preparing":
      return "Chuẩn bị cho Part 2";
    case "listening":
      return "Giám khảo đang lắng nghe bạn";
    case "thinking":
      return "Giám khảo đang nghĩ câu hỏi tiếp theo…";
    case "saving":
      return "Đang lưu câu trả lời…";
    case "save-failed":
    case "finish-failed":
      return "Có lỗi kết nối";
    case "finishing":
      return "Bài thi kết thúc — đang nộp bài…";
    default:
      return "";
  }
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title: "Thi với giám khảo AI" }} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  rule: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
  parts: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  part: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  partActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  partDone: { backgroundColor: colors.success, borderColor: colors.success },
  partText: { fontSize: 13, fontWeight: "800", color: colors.textMuted },
  count: { marginLeft: "auto", fontSize: 13, fontWeight: "700", color: colors.textFaint },
  stage: { alignItems: "center", gap: space.xs, paddingVertical: space.sm },
  status: { fontSize: 15, fontWeight: "800", color: colors.brandInk, textAlign: "center" },
  caption: { fontSize: 17, lineHeight: 25, fontWeight: "700", color: colors.text, textAlign: "center" },
  captionMuted: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
  cueTitle: { fontSize: 19, lineHeight: 26, fontWeight: "800", color: colors.text },
  cueSay: { fontSize: 13, fontWeight: "800", color: colors.navy },
  prep: { alignItems: "stretch", gap: space.xs, marginTop: space.xs },
  prepTime: { fontSize: 38, fontWeight: "900", color: colors.fire, textAlign: "center" },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 8, justifyContent: "center" },
  liveDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.danger },
  liveText: { fontSize: 15, fontWeight: "800", color: colors.text },
  timer: { fontSize: 24, fontWeight: "900", color: colors.text, textAlign: "center" },
  silence: { fontSize: 13, color: colors.fire, textAlign: "center", fontWeight: "700" },
  row: { flexDirection: "row", gap: space.sm },
  warn: { fontSize: 14, lineHeight: 20, color: colors.danger },
  tools: { gap: space.xs },
  tool: { minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
  toolDanger: { borderColor: colors.danger },
  toolText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
});
