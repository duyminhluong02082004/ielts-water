"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useAccount } from "../auth/AccountProvider";
import {
  getCurrentTutorConversation,
  getTutorContext,
  sendTutorMessage,
  startTutorConversation,
  type TutorContextPreview,
  type TutorFailure,
  type TutorMessage,
} from "../../lib/api/tutorClient";
import { TutorOwl, type OwlPose } from "./TutorOwl";
import { GREETING, SKILL_STARTERS, WELCOME, contextStarters, isReadingNavigatorPage, isTutorHidden, pageContextFromPath, skillFromPath } from "./tutorContext";
import styles from "./AiTutorWidget.module.css";
import { useSpeechInput } from "./useSpeechInput";
import { UpgradePrompt } from "../premium/UpgradePrompt";

/*
 * The IELTS AI Tutor: a mascot in the corner that is there before any chat
 * opens, so learners can see there is a tutor to talk to.
 *
 *   ambient:  idle (gentle bounce) → look around → wave + speech bubble
 *             → curious when the pointer comes near → sleep after a long pause
 *   chat:     click → open → thinking (waiting) → answering (reply appears)
 *             → happy (nod) → back to idle
 *
 * The chat pose always wins over the ambient one. Every timer only changes
 * the pose; nothing here calls the AI except sending a message.
 */

const MAX_CHARS = 1_000;
const FIRST_GREETING_MS = 3_000;
const BUBBLE_VISIBLE_MS = 14_000;
const BUBBLE_REPEAT_MS = 45_000;
const SLEEP_AFTER_MS = 90_000;

const FAILURE_TEXT: Record<TutorFailure["kind"], string> = {
  not_authenticated: "Bạn cần đăng nhập lại để trò chuyện.",
  ai_unavailable: "AI Tutor đang tạm nghỉ. Hãy quay lại sau nhé.",
  busy: "AI Tutor đang bận một chút. Bạn thử gửi lại sau vài giây nhé.",
  daily_limit: "Hôm nay bạn đã hỏi nhiều rồi — quay lại vào ngày mai nhé!",
  failed: "AI Tutor chưa trả lời được câu này. Bạn thử hỏi cách khác nhé.",
  network: "Không thể kết nối. Kiểm tra mạng rồi thử lại.",
};

type ChatState =
  | { kind: "closed-unloaded" }
  | { kind: "loading" }
  | { kind: "ready"; aiAvailable: boolean; conversationId: string | null; messages: TutorMessage[] };

export function AiTutorWidget() {
  const pathname = usePathname() ?? "/";
  const query = useSearchParams();
  const hidden = isTutorHidden(pathname, query);
  // RD-TUT-01: during Practice the exam's fixed question bar sits at the bottom, so the owl rides above it.
  const aboveNavigator = isReadingNavigatorPage(pathname, query);
  const skill = skillFromPath(pathname);
  const greetingKey = skill ?? "DEFAULT";
  // AI-06: the lesson or attempt this page shows, as a pointer the server resolves.
  const page = useMemo(() => pageContextFromPath(pathname, query), [pathname, query]);
  const pageKey = page ? JSON.stringify(page) : null;
  const { state: account } = useAccount();

  const [open, setOpen] = useState(false);
  const [ambient, setAmbient] = useState<OwlPose>("idle");
  const [bubble, setBubble] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatState>({ kind: "closed-unloaded" });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<TutorFailure | null>(null);
  const [revealing, setRevealing] = useState<{ id: string; shown: number } | null>(null);
  const [happy, setHappy] = useState(false);
  // Closing the bubble stops the repeats on this page only; every page still
  // opens with the greeting, so the owl always introduces itself as the tutor.
  const [quietPath, setQuietPath] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; value: TutorContextPreview | null } | null>(null);
  const [detachedKey, setDetachedKey] = useState<string | null>(null);
  const [askedKey, setAskedKey] = useState<string | null>(null);

  // Going hidden (e.g. practice -> exam) closes the chat, so it never re-opens by itself later.
  if (hidden && open) setOpen(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const mascotRef = useRef<HTMLButtonElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastActivity = useRef(0);

  // ---- ambient state machine -------------------------------------------

  // Greeting: a few seconds after each page loads, wave and introduce itself
  // as the AI tutor, then again now and then while the chat stays closed.
  const quiet = quietPath === pathname;
  useEffect(() => {
    if (hidden || open) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (quiet) return;
    const greet = () => {
      setAmbient("wave");
      setBubble(GREETING[greetingKey]);
      timers.push(setTimeout(() => setAmbient((pose) => (pose === "wave" ? "idle" : pose)), 1_700));
      timers.push(setTimeout(() => setBubble(null), BUBBLE_VISIBLE_MS));
      timers.push(setTimeout(greet, BUBBLE_VISIBLE_MS + BUBBLE_REPEAT_MS));
    };
    timers.push(setTimeout(greet, FIRST_GREETING_MS));
    return () => timers.forEach(clearTimeout);
  }, [hidden, open, greetingKey, quiet]);

  // RD-TUT-01/02: on Practice and the review page, keep the owl above the exam's fixed question
  // navigator, whatever its height is (passage tabs, wrapping buttons). It
  // mounts after the lesson loads, so look for it until it appears.
  useEffect(() => {
    const root = rootRef.current;
    if (!aboveNavigator || !root) return;
    let observed: Element | null = null;
    const observer = new ResizeObserver(() => measure());
    function measure() {
      const nav = document.querySelector("[data-reading-question-navigator]");
      if (nav !== observed) {
        if (observed) observer.unobserve(observed);
        observed = nav;
        if (nav) observer.observe(nav);
      }
      if (!root) return;
      if (!nav) return root.style.removeProperty("--tutor-bottom-offset");
      const top = nav.getBoundingClientRect().top;
      root.style.setProperty("--tutor-bottom-offset", `${Math.max(0, Math.round(window.innerHeight - top)) + 12}px`);
    }
    measure();
    const timer = setInterval(measure, 500);
    window.addEventListener("resize", measure);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", measure);
      observer.disconnect();
      root.style.removeProperty("--tutor-bottom-offset");
    };
  }, [aboveNavigator]);

  // Look around now and then, and fall asleep after a long quiet spell.
  useEffect(() => {
    if (hidden) return;
    lastActivity.current = Date.now();
    let lookTimer: ReturnType<typeof setTimeout>;
    const scheduleLook = () => {
      lookTimer = setTimeout(() => {
        setAmbient((pose) => (pose === "idle" ? "look" : pose));
        setTimeout(() => setAmbient((pose) => (pose === "look" ? "idle" : pose)), 2_400);
        scheduleLook();
      }, 10_000 + Math.random() * 7_000);
    };
    scheduleLook();
    const sleepCheck = setInterval(() => {
      if (Date.now() - lastActivity.current > SLEEP_AFTER_MS) setAmbient((pose) => (pose === "idle" ? "sleep" : pose));
    }, 5_000);
    return () => {
      clearTimeout(lookTimer);
      clearInterval(sleepCheck);
    };
  }, [hidden]);

  // Eyes follow the pointer (written straight to CSS variables — no
  // re-render per mouse move); any activity wakes a sleeping owl.
  useEffect(() => {
    if (hidden) return;
    let frame = 0;
    let last: { x: number; y: number } | null = null;
    const wake = () => {
      lastActivity.current = Date.now();
      setAmbient((pose) => (pose === "sleep" ? "idle" : pose));
    };
    const onMove = (event: PointerEvent) => {
      last = { x: event.clientX, y: event.clientY };
      wake();
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const owl = mascotRef.current;
        const pupils = pupilsRef.current;
        if (!owl || !pupils || !last) return;
        const box = owl.getBoundingClientRect();
        const dx = last.x - (box.left + box.width / 2);
        const dy = last.y - (box.top + box.height * 0.45);
        const distance = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, distance / 220);
        pupils.style.setProperty("--px", `${((dx / distance) * 3.5 * reach).toFixed(2)}px`);
        pupils.style.setProperty("--py", `${((dy / distance) * 3 * reach).toFixed(2)}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("keydown", wake);
    window.addEventListener("scroll", wake, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("scroll", wake);
    };
  }, [hidden]);

  // ---- chat ------------------------------------------------------------

  const signedIn = account.status === "signed-in";

  useEffect(() => {
    if (!open || !signedIn || chat.kind !== "closed-unloaded") return;
    let cancelled = false;
    void getCurrentTutorConversation().then((result) => {
      if (cancelled) return;
      setChat(
        result.ok
          ? {
              kind: "ready",
              aiAvailable: result.data.aiAvailable,
              conversationId: result.data.conversation?.id ?? null,
              messages: result.data.conversation?.messages ?? [],
            }
          : { kind: "ready", aiAvailable: false, conversationId: null, messages: [] },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [open, signedIn, chat.kind]);

  // What the tutor can see here: loaded once per page when the chat opens.
  useEffect(() => {
    if (!open || !signedIn || !page || !pageKey || preview?.key === pageKey) return;
    let cancelled = false;
    void getTutorContext(page).then((result) => {
      if (!cancelled) setPreview({ key: pageKey, value: result.ok ? result.data.context : null });
    });
    return () => {
      cancelled = true;
    };
  }, [open, signedIn, page, pageKey, preview?.key]);
  const attached = pageKey && preview?.key === pageKey && detachedKey !== pageKey ? preview.value : null;

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Keep the newest message in view.
  const messageCount = chat.kind === "ready" ? chat.messages.length : 0;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messageCount, sending, revealing?.shown]);

  // "Answering": reveal the reply over about a second, then nod happily.
  useEffect(() => {
    if (!revealing || chat.kind !== "ready") return;
    const message = chat.messages.find((candidate) => candidate.id === revealing.id);
    if (!message) return;
    if (revealing.shown >= message.content.length) {
      const done = setTimeout(() => {
        setRevealing(null);
        setHappy(true);
      }, 0);
      return () => clearTimeout(done);
    }
    const step = Math.max(4, Math.ceil(message.content.length / 45));
    const timer = setTimeout(() => setRevealing({ id: revealing.id, shown: revealing.shown + step }), 24);
    return () => clearTimeout(timer);
  }, [revealing, chat]);

  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2_400);
    return () => clearTimeout(timer);
  }, [happy]);

  const voice = useSpeechInput(setDraft);
  const cancelVoice = voice.cancel;
  const clearVoiceError = voice.clearError;

  useEffect(() => {
    if (!open) cancelVoice();
  }, [open, cancelVoice]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || sending || chat.kind !== "ready") return;
      cancelVoice();
      clearVoiceError();
      setFailure(null);
      setSending(true);
      setDraft("");

      let conversationId = chat.conversationId;
      if (!conversationId) {
        const started = await startTutorConversation();
        if (!started.ok) {
          setSending(false);
          setFailure(started.failure);
          return;
        }
        conversationId = started.data.id;
      }

      const optimistic: TutorMessage = { id: `local-${Date.now()}`, role: "user", content, suggestions: [], createdAt: new Date().toISOString() };
      setChat((current) => (current.kind === "ready" ? { ...current, conversationId, messages: [...current.messages, optimistic] } : current));

      if (attached) setAskedKey(pageKey);
      const result = await sendTutorMessage(conversationId, content, skill, attached ? page : null);
      setSending(false);
      if (!result.ok) {
        setFailure(result.failure);
        return;
      }
      const reply = result.data;
      setChat((current) => (current.kind === "ready" ? { ...current, messages: [...current.messages, reply] } : current));
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduceMotion) setHappy(true);
      else setRevealing({ id: reply.id, shown: 0 });
    },
    [chat, sending, skill, attached, page, pageKey, cancelVoice, clearVoiceError],
  );

  async function newConversation() {
    if (sending) return;
    cancelVoice();
    clearVoiceError();
    const started = await startTutorConversation();
    if (started.ok) {
      setChat((current) => (current.kind === "ready" ? { ...current, conversationId: started.data.id, messages: [] } : current));
      setFailure(null);
      inputRef.current?.focus();
    } else setFailure(started.failure);
  }

  function openChat() {
    setOpen(true);
    setBubble(null);
    setAmbient("idle");
  }

  function dismissBubble() {
    setQuietPath(pathname);
    setBubble(null);
  }

  function onInputKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        mascotRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (hidden) return null;

  const chatPose: OwlPose | null = sending ? "thinking" : revealing ? "answering" : happy ? "happy" : null;
  const pose = chatPose ?? ambient;
  const ready = chat.kind === "ready" ? chat : null;
  const lastAssistant = ready ? [...ready.messages].reverse().find((message) => message.role === "assistant") : undefined;

  return (
    <div ref={rootRef} className={`${styles.root} ${aboveNavigator ? styles.rootAboveNavigator : ""}`}>
      {open ? (
        <section className={styles.panel} role="dialog" aria-label="IELTS AI Tutor">
          <header className={styles.header}>
            <span className={styles.avatar}>
              <TutorOwl pose={pose} />
            </span>
            <div className={styles.headerText}>
              <p className={styles.title}>IELTS AI Tutor</p>
              <p className={styles.status}>
                <span className={`${styles.dot} ${sending ? styles.dotBusy : ""}`} aria-hidden />
                {sending ? "Đang suy nghĩ…" : "Online"}
              </p>
            </div>
            {ready && ready.messages.length > 0 ? (
              <button type="button" className={styles.headerButton} onClick={() => void newConversation()} title="Cuộc trò chuyện mới">
                ＋
              </button>
            ) : null}
            <button type="button" className={styles.headerButton} onClick={() => setOpen(false)} aria-label="Đóng">
              ✕
            </button>
          </header>

          <div className={styles.messages} ref={listRef} aria-live="polite">
            <Bubble role="assistant">{WELCOME[greetingKey]}</Bubble>

            {!signedIn ? (
              <div className={styles.notice}>
                <p>Đăng nhập để trò chuyện với AI Tutor và lưu lại cuộc trò chuyện.</p>
                <Link href="/login" className={styles.noticeLink}>
                  Đăng nhập
                </Link>
              </div>
            ) : chat.kind !== "ready" ? (
              <p className={styles.loading}>Đang mở cuộc trò chuyện…</p>
            ) : !chat.aiAvailable ? (
              <p className={styles.notice}>{FAILURE_TEXT.ai_unavailable}</p>
            ) : (
              <>
                {chat.messages.length === 0 ? (
                  <div className={styles.starters}>
                    {SKILL_STARTERS.map((starter) => (
                      <button key={starter.skill} type="button" className={styles.starter} onClick={() => void send(starter.question)}>
                        <span aria-hidden>{starter.skill === "READING" ? "📖" : starter.skill === "LISTENING" ? "🎧" : starter.skill === "WRITING" ? "✍️" : "🎤"}</span>
                        {starter.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {chat.messages.map((message) => {
                  const text = revealing?.id === message.id ? message.content.slice(0, revealing.shown) : message.content;
                  return (
                    <Bubble key={message.id} role={message.role}>
                      {message.role === "assistant" ? <FormattedReply text={text} /> : text}
                    </Bubble>
                  );
                })}
                {sending ? (
                  <div className={`${styles.bubble} ${styles.assistant} ${styles.typing}`} aria-label="AI Tutor đang suy nghĩ">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}
                {!sending && !revealing && lastAssistant && lastAssistant.suggestions.length > 0 && chat.messages.at(-1)?.id === lastAssistant.id ? (
                  <div className={styles.suggestions}>
                    {lastAssistant.suggestions.map((suggestion) => (
                      <button key={suggestion} type="button" className={styles.suggestion} onClick={() => void send(suggestion)}>
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}
            {failure ? <p className={styles.failure}>{FAILURE_TEXT[failure.kind]}</p> : null}
            {failure?.kind === "daily_limit" ? <UpgradePrompt feature="TUTOR_MESSAGE" /> : null}
          </div>

          {attached && ready?.aiAvailable ? (
            <div className={styles.contextBar}>
              <div className={styles.contextRow}>
                <span className={styles.contextChip} title="AI Tutor đọc nội dung bài này để trả lời sát với bài của bạn">
                  <span aria-hidden>{attached.skill === "READING" ? "📖" : attached.skill === "LISTENING" ? "🎧" : attached.skill === "WRITING" ? "✍️" : "🎤"}</span>
                  <span className={styles.contextText}>
                    Đang xem: <strong>{attached.label}</strong>
                    {attached.withAttempt ? " · bài làm của bạn" : ""}
                  </span>
                </span>
                <button type="button" className={styles.contextClose} onClick={() => setDetachedKey(pageKey)} aria-label="Không dùng bài này khi trả lời" title="Không dùng bài này">
                  ✕
                </button>
              </div>
              {askedKey !== pageKey && !sending ? (
                <div className={styles.contextStarters}>
                  {contextStarters(attached.skill, attached.withAttempt).map((question) => (
                    <button key={question} type="button" className={styles.suggestion} onClick={() => void send(question)}>
                      {question}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {voice.error ? (
            <p className={styles.voiceError} role="alert">
              {voice.error}
            </p>
          ) : null}
          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value.slice(0, MAX_CHARS));
                clearVoiceError();
              }}
              readOnly={voice.listening}
              onKeyDown={onInputKey}
              rows={1}
              placeholder={voice.listening ? "Đang nghe…" : signedIn ? "Hỏi bất cứ điều gì về IELTS…" : "Đăng nhập để hỏi AI Tutor"}
              disabled={!ready || !ready.aiAvailable || sending}
              className={styles.input}
              aria-label="Tin nhắn cho AI Tutor"
            />
            {voice.supported && signedIn && !sending ? (
              <>
                <button
                  type="button"
                  className={styles.langChip}
                  onClick={voice.toggleLang}
                  disabled={voice.listening}
                  aria-label={`Ngôn ngữ giọng nói: ${voice.lang === "vi-VN" ? "Tiếng Việt" : "English"}. Bấm để đổi`}
                >
                  {voice.lang === "vi-VN" ? "VI" : "EN"}
                </button>
                <button
                  type="button"
                  className={`${styles.mic} ${voice.listening ? styles.micOn : ""}`}
                  onClick={() => {
                    if (voice.listening) voice.stop();
                    else voice.start(draft);
                  }}
                  disabled={!ready || !ready.aiAvailable}
                  aria-pressed={voice.listening}
                  aria-label={voice.listening ? "Dừng ghi âm" : "Hỏi bằng giọng nói"}
                  title={voice.listening ? "Dừng ghi âm" : "Hỏi bằng giọng nói"}
                >
                  {voice.listening ? <span className={styles.micDot} aria-hidden /> : <MicIcon />}
                </button>
              </>
            ) : null}
            <button type="submit" className={styles.send} disabled={!draft.trim() || !ready || !ready.aiAvailable || sending} aria-label="Gửi">
              ➤
            </button>
          </form>
        </section>
      ) : null}

      {bubble && !open ? (
        <div className={styles.speech} role="status">
          <button type="button" className={styles.speechBody} onClick={openChat}>
            <span className={styles.speechText}>{bubble}</span>
            <span className={styles.speechHint}>✨ IELTS AI Tutor · bấm để chat</span>
          </button>
          <button type="button" className={styles.speechClose} onClick={dismissBubble} aria-label="Ẩn lời chào">
            ✕
          </button>
        </div>
      ) : null}

      <button
        ref={mascotRef}
        type="button"
        className={`${styles.mascot} ${open ? styles.mascotOpen : ""}`}
        onClick={() => (open ? setOpen(false) : openChat())}
        onPointerEnter={() => setAmbient((current) => (current === "idle" || current === "look" || current === "sleep" ? "curious" : current))}
        onPointerLeave={() => setAmbient((current) => (current === "curious" ? "idle" : current))}
        aria-label={open ? "Đóng IELTS AI Tutor" : "Mở IELTS AI Tutor"}
        aria-expanded={open}
      >
        <span className={styles.bounce}>
          <TutorOwl pose={pose} pupilsRef={pupilsRef} />
          {pose === "sleep" ? (
            <span className={styles.zzz} aria-hidden>
              z<span>z</span>
            </span>
          ) : null}
          {pose === "thinking" && !open ? (
            <span className={styles.thought} aria-hidden>
              •••
            </span>
          ) : null}
        </span>
        <span className={styles.shadow} aria-hidden />
      </button>
    </div>
  );
}

function MicIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: ReactNode }) {
  return <div className={`${styles.bubble} ${role === "user" ? styles.user : styles.assistant}`}>{children}</div>;
}

/** The tutor's reply: paragraphs, "- " bullets and **bold** only — rendered as text, never as HTML. */
function FormattedReply({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className={styles.replyList}>
          {bullets.map((item, index) => (
            <li key={index}>{inline(item)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  // Models sometimes run bullets together on one line ("…done. - Next…");
  // a dash right after a sentence end starts a new bullet.
  const normalized = text.replace(/([.:!?])[ \t]+[-•][ \t]+/g, "$1\n- ");
  for (const line of normalized.split("\n")) {
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bullet) bullets.push(bullet[1]);
    else {
      flush();
      if (line.trim()) blocks.push(<p key={`p-${blocks.length}`}>{inline(line)}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : part,
  );
}
