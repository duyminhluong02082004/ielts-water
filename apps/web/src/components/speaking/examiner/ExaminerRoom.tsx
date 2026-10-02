"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  askExaminerFollowUp,
  examinerLineSpeechUrl,
  examinerTurnSpeechUrl,
  type ExaminerLine,
  type ExaminerScript,
} from "../../../lib/api/speakingClient";
import { useAudioRecorder, type Recording } from "../../../lib/speaking/useAudioRecorder";
import { useExaminerVoice } from "../../../lib/speaking/useExaminerVoice";
import { useLiveTranscript } from "../../../lib/speaking/useLiveTranscript";
import { useSpeakingSession } from "../../../lib/speaking/useSpeakingSession";
import { TutorOwl, type OwlPose } from "../../tutor/TutorOwl";
import styles from "./ExaminerRoom.module.css";

type AskLine = Extract<ExaminerLine, { kind: "ask" }>;

type Phase =
  | { kind: "ready" }
  | { kind: "examiner"; text: string }
  | { kind: "preparing"; secondsLeft: number }
  | { kind: "listening"; maxSeconds: number; prompt: string }
  | { kind: "thinking" }
  | { kind: "saving" }
  | { kind: "save-failed" }
  | { kind: "finishing" }
  | { kind: "finish-failed" };

type AnswerOutcome =
  | { kind: "recorded"; recording: Recording; transcript: string }
  | { kind: "repeat" }
  | { kind: "skip" }
  | { kind: "none" }
  | { kind: "denied" };

// How long a silence ends an answer, once the learner has said something.
// Generous on purpose: people stop to think mid-answer, and being cut off
// is far worse than waiting a few seconds more.
const SILENCE_STOP_MS: Record<1 | 2 | 3, number> = { 1: 5_000, 2: 7_000, 3: 5_500 };
const AUTO_STOP_KEY = "iw.examiner.autoStop";

function readAutoStop(): boolean {
  try {
    return window.localStorage.getItem(AUTO_STOP_KEY) !== "off";
  } catch {
    return true;
  }
}
const FOLLOW_UP_SUFFIX = "~follow-up";

const PART_LABEL: Record<1 | 2 | 3, string> = { 1: "Part 1 · Giới thiệu", 2: "Part 2 · Cue Card", 3: "Part 3 · Thảo luận" };

function readLineIndex(draftState: unknown, lineCount: number): number | null {
  const value = (draftState as { lineIndex?: unknown } | null)?.lineIndex;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < lineCount ? value : null;
}

/**
 * AI-05 — a Speaking mock test as a conversation with the AI examiner.
 * One sequential "conductor" runs the script: the examiner speaks, a tone
 * marks the learner's turn, the microphone listens until the learner stops
 * talking, the answer is saved, and at fixed points the examiner asks a
 * follow-up on what was just said. Everything is saved as it happens, so a
 * refresh resumes from the last question.
 */
export function ExaminerRoom({ script }: { script: ExaminerScript }) {
  const router = useRouter();
  const lines = script.lines;
  const session = useSpeakingSession({ lessonId: script.lessonId, mode: "EXAM", enabled: true });
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  });

  const voice = useExaminerVoice(script.voiceAvailable);
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });
  const [lineIndex, setLineIndex] = useState(0);
  const [captions, setCaptions] = useState(true);
  const [liveText, setLiveText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const levelRef = useRef<HTMLDivElement | null>(null);
  const runRef = useRef(0);
  const answerRef = useRef<((outcome: AnswerOutcome) => void) | null>(null);
  const skipPrepRef = useRef<(() => void) | null>(null);
  const retryRef = useRef<((retry: boolean) => void) | null>(null);
  const [maxMs, setMaxMs] = useState(60_000);
  const [silenceMs, setSilenceMs] = useState(SILENCE_STOP_MS[1]);
  // Whether a silence ends the answer by itself (a per-viewer preference).
  const [autoStop, setAutoStop] = useState(readAutoStop);
  // Seconds left before an auto-stop, while the learner is silent.
  const [silenceLeft, setSilenceLeft] = useState<number | null>(null);

  const live = useLiveTranscript(setLiveText);
  const recorder = useAudioRecorder({
    maxDurationMs: maxMs,
    silenceStopMs: autoStop ? silenceMs : undefined,
    onLevel: (level) => levelRef.current?.style.setProperty("--level", level.toFixed(3)),
    onSilence: (remainingMs) => setSilenceLeft(remainingMs === null ? null : Math.max(1, Math.ceil(remainingMs / 1000))),
    onRecorded: (recording) => {
      const transcript = live.stop();
      answerRef.current?.({ kind: "recorded", recording, transcript });
    },
  });

  // The conductor starts each take with the limits of that question, which
  // reach the recorder through a render — so it calls the latest recorder.
  const recorderRef = useRef(recorder);
  useEffect(() => {
    recorderRef.current = recorder;
  });

  // A take that ends without audio settles the wait too. A blocked
  // microphone stops the test: nothing can go on without it.
  useEffect(() => {
    if (!answerRef.current) return;
    if (recorder.status === "denied" || recorder.status === "error") {
      live.stop();
      answerRef.current({ kind: recorder.status === "denied" ? "denied" : "none" });
    }
  }, [recorder.status, live]);

  const askLines = useMemo(() => lines.filter((line): line is AskLine => line.kind === "ask"), [lines]);
  const current = lines[lineIndex];
  const currentPart = current && current.part !== 0 ? current.part : lineIndex === 0 ? 1 : (lines.slice(0, lineIndex).reverse().find((line) => line.part !== 0)?.part ?? 3);
  const answered = askLines.filter((line) => session.recordings[line.questionKey]).length;
  const resumeAt = session.attemptId ? readLineIndex(session.draftState, lines.length) : null;

  const speechUrlFor = useCallback((line: ExaminerLine) => examinerLineSpeechUrl(script.test.slug, line.id), [script.test.slug]);

  // ---- one answer -------------------------------------------------------

  const listen = useCallback(
    (part: 1 | 2 | 3, maxSeconds: number, prompt: string): Promise<AnswerOutcome> => {
      setMaxMs(maxSeconds * 1000);
      setSilenceMs(SILENCE_STOP_MS[part]);
      return new Promise((resolve) => {
        answerRef.current = (outcome) => {
          answerRef.current = null;
          resolve(outcome);
        };
        setPhase({ kind: "listening", maxSeconds, prompt });
        setLiveText("");
        setSilenceLeft(null);
        playTurnTone();
        // The recorder reads the new limits on its next start.
        setTimeout(() => {
          void recorderRef.current.start();
          live.start();
        }, 60);
      });
    },
    [live],
  );

  const save = useCallback(async (run: number, questionKey: string, recording: Recording): Promise<boolean> => {
    for (;;) {
      if (runRef.current !== run) return false;
      setPhase({ kind: "saving" });
      const failure = await sessionRef.current.saveRecording(questionKey, recording);
      if (!failure) return true;
      setPhase({ kind: "save-failed" });
      const retry = await new Promise<boolean>((resolve) => {
        retryRef.current = resolve;
      });
      retryRef.current = null;
      if (!retry) return false;
    }
  }, []);

  /** Ask (or re-ask), listen, save. Returns the transcript the browser heard, or null when skipped. */
  const answerQuestion = useCallback(
    async (run: number, part: 1 | 2 | 3, key: string, speak: () => Promise<void>, maxSeconds: number, prompt: string): Promise<string | null> => {
      for (;;) {
        await speak();
        if (runRef.current !== run) return null;
        const outcome = await listen(part, maxSeconds, prompt);
        if (runRef.current !== run) return null;
        if (outcome.kind === "repeat") continue;
        if (outcome.kind === "skip") return null;
        if (outcome.kind === "denied") {
          // Nothing can go on without the microphone: stop, explain, let them resume.
          runRef.current += 1;
          setStarted(false);
          setNotice("Bạn đã chặn micro. Hãy cho phép micro trong cài đặt trình duyệt, rồi bấm “Tiếp tục bài thi”.");
          return null;
        }
        if (outcome.kind === "none") {
          setNotice("Mình chưa nghe rõ câu trả lời. Bạn trả lời lại nhé — hoặc bấm “Bỏ qua câu này”.");
          recorderRef.current.reset();
          continue;
        }
        setNotice(null);
        const saved = await save(run, key, outcome.recording);
        recorderRef.current.reset();
        return saved ? outcome.transcript : null;
      }
    },
    [listen, save],
  );

  const prepare = useCallback((seconds: number, token: number) => {
    return new Promise<void>((resolve) => {
      let left = seconds;
      setPhase({ kind: "preparing", secondsLeft: left });
      const timer = setInterval(() => {
        left -= 1;
        if (runRef.current !== token || left <= 0) done();
        else setPhase({ kind: "preparing", secondsLeft: left });
      }, 1000);
      const done = () => {
        clearInterval(timer);
        skipPrepRef.current = null;
        resolve();
      };
      skipPrepRef.current = done;
    });
  }, []);

  const finish = useCallback(
    async (token: number) => {
      setPhase({ kind: "finishing" });
      const order = askLines.flatMap((line) => [line.questionKey, `${line.questionKey}${FOLLOW_UP_SUFFIX}`]);
      for (;;) {
        if (runRef.current !== token) return;
        const result = await sessionRef.current.finish(order);
        if (result.ok) {
          router.push(`/speaking/sessions/${result.attemptId}`);
          return;
        }
        setPhase({ kind: "finish-failed" });
        const retry = await new Promise<boolean>((resolve) => {
          retryRef.current = resolve;
        });
        retryRef.current = null;
        if (!retry) return;
      }
    },
    [askLines, router],
  );

  // ---- the conductor ----------------------------------------------------

  const run = useCallback(
    async (from: number) => {
      const token = ++runRef.current;
      const alive = () => runRef.current === token;
      const attemptId = await sessionRef.current.ensureAttempt();
      if (!alive()) return;
      if (!attemptId) {
        setNotice("Không bắt đầu được bài thi. Kiểm tra mạng rồi thử lại.");
        setStarted(false);
        return;
      }

      for (let index = from; index < lines.length; index += 1) {
        if (!alive()) return;
        const line = lines[index];
        setLineIndex(index);
        if (line.kind === "say") {
          setPhase({ kind: "examiner", text: line.text });
          const next = lines[index + 1];
          if (next) voice.prefetch(speechUrlFor(next));
          await voice.say(speechUrlFor(line), line.text);
          continue;
        }

        void sessionRef.current.saveDraft({ lineIndex: index });
        const next = lines[index + 1];
        if (next) voice.prefetch(speechUrlFor(next));

        let transcript: string | null;
        if (line.part === 2) {
          // The cue card: read it out, give the minute, then the two minutes.
          setPhase({ kind: "examiner", text: line.text });
          await voice.say(speechUrlFor(line), line.text);
          if (!alive()) return;
          await prepare(line.preparationSeconds ?? 60, token);
          if (!alive()) return;
          transcript = await answerQuestion(token, 2, line.questionKey, async () => undefined, line.maxAnswerSeconds, "Bắt đầu nói về chủ đề trên thẻ — tối đa 2 phút.");
        } else {
          transcript = await answerQuestion(
            token,
            line.part,
            line.questionKey,
            async () => {
              setPhase({ kind: "examiner", text: line.text });
              await voice.say(speechUrlFor(line), line.text);
            },
            line.maxAnswerSeconds,
            line.text,
          );
        }
        if (!alive()) return;

        if (line.followUp && transcript !== null) {
          setPhase({ kind: "thinking" });
          // A short "I see." covers the wait, the way an examiner would.
          const filler = script.fillers.length ? script.fillers[index % script.fillers.length] : null;
          const [turn] = await Promise.all([
            askExaminerFollowUp(attemptId, { questionKey: line.questionKey, ...(transcript ? { transcript } : {}) }),
            filler ? voice.say(speechUrlFor(filler), filler.text) : Promise.resolve(),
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
                await voice.say(turnUrl, turn.data.questionText);
              },
              turn.data.maxAnswerSeconds,
              turn.data.questionText,
            );
          }
        }
      }

      if (!alive()) return;
      await finish(token);
    },
    [lines, script.fillers, voice, speechUrlFor, answerQuestion, prepare, finish],
  );

  // Leaving the room stops everything: the conductor, the voice, the microphone.
  const stopVoice = voice.stop;
  useEffect(
    () => () => {
      runRef.current += 1;
      stopVoice();
    },
    [stopVoice],
  );

  const begin = (from: number) => {
    setStarted(true);
    setNotice(null);
    void run(from);
  };

  const endTest = async () => {
    if (!window.confirm("Kết thúc bài thi bây giờ? Những câu đã trả lời vẫn được lưu nếu bạn chọn nộp bài.")) return;
    runRef.current += 1;
    voice.stop();
    recorder.reset();
    live.stop();
    const anyAnswer = Object.keys(sessionRef.current.recordings).length > 0;
    if (anyAnswer && window.confirm("Nộp những câu đã trả lời để xem lại và chấm? (Chọn Huỷ để bỏ bài thi.)")) {
      await finish(runRef.current);
      return;
    }
    await sessionRef.current.abandon();
    router.push("/speaking/examiner");
  };

  // ---- view -------------------------------------------------------------

  if (session.load === "loading") return <p className="text-sm text-slate-500">Đang chuẩn bị phòng thi…</p>;
  if (session.load === "error") return <p className="text-sm text-rose-700">Không mở được phòng thi. Hãy tải lại trang.</p>;

  if (!started) {
    return (
      <section className={styles.lobby}>
        <div className={styles.lobbyOwl}>
          <TutorOwl pose="wave" title="Giám khảo Owl" />
        </div>
        <div className={styles.lobbyText}>
          <h2 className={styles.lobbyTitle}>Giám khảo Owl đã sẵn sàng</h2>
          <ul className={styles.rules}>
            <li>Giám khảo hỏi bằng giọng nói — bạn trả lời bằng giọng nói, như thi thật.</li>
            <li>Nghe tiếng “bíp” là đến lượt bạn. Bạn cứ thoải mái dừng lại suy nghĩ; chỉ khi im lặng vài giây hệ thống mới tự dừng ghi (và báo trước) — hoặc bấm “Tôi nói xong”.</li>
            <li>Giám khảo sẽ hỏi thêm dựa trên chính câu bạn vừa nói.</li>
            <li>Part 2 có 1 phút chuẩn bị và tối đa 2 phút nói. Toàn bài khoảng 12–15 phút.</li>
            <li>Dùng tai nghe để micro không thu lại giọng giám khảo.</li>
          </ul>
          {!recorder.isSupported ? (
            <p className={styles.warning}>Trình duyệt này chưa hỗ trợ ghi âm. Hãy dùng Chrome, Edge hoặc Safari mới.</p>
          ) : null}
          {!script.voiceAvailable ? <p className={styles.hint}>Giọng giám khảo đang dùng giọng đọc của trình duyệt.</p> : null}
          {notice ? <p className={styles.warning}>{notice}</p> : null}
          <div className={styles.lobbyActions}>
            {resumeAt !== null ? (
              <>
                <button type="button" className={styles.primary} onClick={() => begin(resumeAt)} disabled={!recorder.isSupported}>
                  Tiếp tục bài thi ({answered}/{askLines.length} câu)
                </button>
                <button type="button" className={styles.secondary} onClick={() => begin(0)} disabled={!recorder.isSupported}>
                  Làm lại từ đầu
                </button>
              </>
            ) : (
              <button type="button" className={styles.primary} onClick={() => begin(0)} disabled={!recorder.isSupported}>
                Bắt đầu thi với giám khảo
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const pose: OwlPose =
    phase.kind === "examiner" ? "answering" : phase.kind === "listening" ? "curious" : phase.kind === "preparing" ? "look" : phase.kind === "finishing" ? "happy" : "thinking";
  const cue = script.cueCard;
  const showCueCard = cue && current?.kind === "ask" && current.part === 2;

  return (
    <section className={styles.room} aria-live="polite">
      <div className={styles.parts} aria-label="Tiến độ bài thi">
        {([1, 2, 3] as const).map((part) => (
          <span key={part} className={`${styles.part} ${part === currentPart ? styles.partActive : ""} ${part < currentPart ? styles.partDone : ""}`}>
            {PART_LABEL[part]}
          </span>
        ))}
        <span className={styles.count}>
          {answered}/{askLines.length} câu
        </span>
      </div>

      <div className={styles.stage}>
        <div className={`${styles.examiner} ${phase.kind === "examiner" && voice.speaking ? styles.examinerTalking : ""}`}>
          <span className={styles.ring} aria-hidden="true" />
          <span className={`${styles.ring} ${styles.ringLate}`} aria-hidden="true" />
          <div className={styles.owl}>
            <TutorOwl pose={pose} title="Giám khảo Owl" />
          </div>
        </div>
        <p className={styles.status}>{statusText(phase)}</p>
        {captions && phase.kind === "examiner" ? <p className={styles.caption}>“{phase.text}”</p> : null}
        {captions && phase.kind === "listening" && current?.kind === "ask" && current.part !== 2 ? <p className={styles.captionMuted}>{phase.prompt}</p> : null}
      </div>

      {showCueCard ? (
        <article className={styles.cueCard}>
          <p className={styles.cueEyebrow}>Part 2 · Cue Card</p>
          <h3 className={styles.cueTitle}>{cue.questionText}</h3>
          <p className={styles.cueSay}>You should say:</p>
          <ul className={styles.cuePoints}>
            {cue.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          {cue.closing ? <p className={styles.cueClosing}>{cue.closing}</p> : null}
          {phase.kind === "preparing" ? (
            <div className={styles.prep}>
              <span className={styles.prepTime}>0:{String(phase.secondsLeft).padStart(2, "0")}</span>
              <span>Thời gian chuẩn bị — bạn có thể ghi chú ra giấy.</span>
              <button type="button" className={styles.secondary} onClick={() => skipPrepRef.current?.()}>
                Tôi đã sẵn sàng
              </button>
            </div>
          ) : null}
        </article>
      ) : null}

      <div className={styles.learner}>
        <div className={`${styles.mic} ${phase.kind === "listening" ? styles.micLive : ""}`} ref={levelRef} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <path d="M12 19v3" />
          </svg>
        </div>
        {phase.kind === "listening" ? (
          <p className={styles.timer}>
            {formatSeconds(recorder.elapsedMs / 1000)} / {formatSeconds(phase.maxSeconds)}
          </p>
        ) : null}
        {phase.kind === "listening" && silenceLeft !== null ? (
          <p className={styles.silenceWarning} role="status">
            Bạn vẫn đang trả lời? Cứ nói tiếp — tự dừng sau {silenceLeft} giây.
          </p>
        ) : null}
        {captions && phase.kind === "listening" && liveText ? <p className={styles.liveText}>{liveText}</p> : null}
        {notice ? <p className={styles.warning}>{notice}</p> : null}
        {recorder.status === "denied" ? <p className={styles.warning}>Bạn đã chặn micro. Hãy cho phép micro trong cài đặt trình duyệt rồi tải lại trang.</p> : null}
      </div>

      <div className={styles.controls}>
        {phase.kind === "listening" ? (
          <>
            <button type="button" className={styles.primary} onClick={() => recorder.stop()} disabled={recorder.status !== "recording"}>
              Tôi nói xong
            </button>
            {current?.kind === "ask" && current.part !== 2 ? (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  live.stop();
                  recorder.reset();
                  answerRef.current?.({ kind: "repeat" });
                }}
              >
                Nhắc lại câu hỏi
              </button>
            ) : null}
            <button
              type="button"
              className={styles.ghost}
              onClick={() => {
                live.stop();
                recorder.reset();
                answerRef.current?.({ kind: "skip" });
              }}
            >
              Bỏ qua câu này
            </button>
          </>
        ) : null}
        {phase.kind === "save-failed" || phase.kind === "finish-failed" ? (
          <>
            <p className={styles.warning}>{phase.kind === "save-failed" ? "Chưa lưu được câu trả lời." : "Chưa nộp được bài thi."} Kiểm tra mạng rồi thử lại.</p>
            <button type="button" className={styles.primary} onClick={() => retryRef.current?.(true)}>
              Thử lại
            </button>
            {phase.kind === "save-failed" ? (
              <button type="button" className={styles.ghost} onClick={() => retryRef.current?.(false)}>
                Bỏ qua câu này
              </button>
            ) : null}
          </>
        ) : null}
        <span className={styles.spacer} />
        <button
          type="button"
          className={styles.ghost}
          aria-pressed={autoStop}
          title="Khi bật, im lặng vài giây sẽ tự kết thúc câu trả lời"
          onClick={() =>
            setAutoStop((value) => {
              try {
                window.localStorage.setItem(AUTO_STOP_KEY, value ? "off" : "on");
              } catch {
                // A preference only; the room works without storage.
              }
              return !value;
            })
          }
        >
          Tự dừng khi im lặng: {autoStop ? "Bật" : "Tắt"}
        </button>
        <button type="button" className={styles.ghost} onClick={() => setCaptions((value) => !value)} aria-pressed={captions}>
          {captions ? "Ẩn phụ đề" : "Hiện phụ đề"}
        </button>
        <button type="button" className={styles.ghostDanger} onClick={() => void endTest()} disabled={phase.kind === "finishing"}>
          Kết thúc bài thi
        </button>
      </div>
    </section>
  );
}

function statusText(phase: Phase): string {
  switch (phase.kind) {
    case "examiner":
      return "Giám khảo đang nói…";
    case "preparing":
      return "Chuẩn bị cho Part 2";
    case "listening":
      return "Đến lượt bạn — giám khảo đang lắng nghe";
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

function formatSeconds(total: number): string {
  const seconds = Math.max(0, Math.floor(total));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A short, soft two-note tone: "your turn". */
function playTurnTone(): void {
  try {
    const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const gain = context.createGain();
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
    [660, 880].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(context.currentTime + index * 0.11);
      oscillator.stop(context.currentTime + 0.32);
    });
    setTimeout(() => void context.close().catch(() => undefined), 600);
  } catch {
    // A missing tone never blocks the test.
  }
}
