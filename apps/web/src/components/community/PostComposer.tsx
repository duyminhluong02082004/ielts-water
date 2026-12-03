"use client";

import { useState } from "react";
import { communityContactText, createPost, getJournalSummary, localDay, postJournal, type JournalSummary, type Post, type Tag, type WritablePostType } from "../../lib/api/communityClient";
import { VerifiedAttachment } from "./VerifiedAttachment";
import { POST_TYPE_LABELS, TYPE_HINTS, WRITABLE_TYPES } from "./communityLabels";
import styles from "./Community.module.css";

const MAX_TAGS = 5;

/** SOC-01 — write a post. Only the server decides the author and the score. */
export function PostComposer({
  tags,
  onPosted,
  initialType = "STATUS",
  defaultOpen = false,
  onClose,
}: {
  tags: Tag[];
  onPosted: (post: Post) => void;
  /** Opened from a quick action ("Đặt câu hỏi", "Nhật ký học"): start on that type. */
  initialType?: WritablePostType;
  defaultOpen?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [type, setType] = useState<WritablePostType>(initialType);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [isPrivate, setPrivate] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });
  // SOC-02: a journal entry built from a day's submitted work; the server attaches the summary again on send.
  const [journal, setJournal] = useState<JournalSummary | null>(null);
  const [journalState, setJournalState] = useState<{ kind: "idle" | "loading" } | { kind: "empty" | "error"; message: string }>({ kind: "idle" });

  const fromActivity = type === "JOURNAL" && journal !== null;
  const needsTitle = type === "BLOG";
  const canSend = body.trim().length > 0 && (!needsTitle || title.trim().length >= 3) && state.kind !== "sending";

  const toggleTag = (slug: string) =>
    setChosen((current) => (current.includes(slug) ? current.filter((value) => value !== slug) : current.length >= MAX_TAGS ? current : [...current, slug]));

  const reset = () => {
    setTitle("");
    setBody("");
    setChosen([]);
    setPrivate(false);
    setJournal(null);
    setJournalState({ kind: "idle" });
    setState({ kind: "idle" });
    setOpen(false);
    onClose?.();
  };

  const send = async () => {
    setState({ kind: "sending" });
    const visibility = isPrivate ? "PRIVATE" : "PUBLIC";
    const result = fromActivity
      ? await postJournal({ date: journal.date, body, tags: chosen, visibility })
      : await createPost({ type, title: title.trim() ? title.trim() : undefined, body, tags: chosen, visibility });
    if (result.ok) {
      onPosted(result.data);
      reset();
    } else if (result.code === "CONTACT_INFO") {
      setState({ kind: "error", message: communityContactText(result.details) });
    } else if (result.status === 429) {
      setState({ kind: "error", message: "Bạn đăng bài hơi nhanh. Hãy đợi một lúc rồi đăng tiếp." });
    } else if (result.status === 400 && title.trim() && title.trim().length < 3) {
      setState({ kind: "error", message: "Tiêu đề cần ít nhất 3 ký tự." });
    } else {
      setState({ kind: "error", message: "Chưa đăng được bài. Hãy thử lại." });
    }
  };

  const loadActivity = async (daysAgo: number) => {
    setJournalState({ kind: "loading" });
    const result = await getJournalSummary(localDay(daysAgo));
    if (!result.ok) {
      setJournalState({ kind: "error", message: "Chưa lấy được hoạt động. Hãy thử lại." });
    } else if (!result.data.activities) {
      setJournalState({ kind: "empty", message: daysAgo ? "Hôm qua bạn chưa nộp bài nào." : "Hôm nay bạn chưa nộp bài nào. Làm một bài rồi quay lại nhé!" });
    } else {
      const { draft, ...summary } = result.data;
      setJournal(summary);
      if (!body.trim()) setBody(draft);
      setJournalState({ kind: "idle" });
    }
  };

  if (!open) {
    return (
      <button type="button" className={`${styles.card} ${styles.hint}`} style={{ textAlign: "left", fontSize: "0.92rem" }} onClick={() => setOpen(true)}>
        Hôm nay bạn học được gì? Chia sẻ, đặt câu hỏi hoặc ghi nhật ký…
      </button>
    );
  }

  return (
    <section className={`${styles.card} ${styles.composer}`} aria-label="Đăng bài mới">
      <div className={styles.chips} role="group" aria-label="Loại bài">
        {WRITABLE_TYPES.map((value) => (
          <button key={value} type="button" className={styles.chip} aria-pressed={type === value} onClick={() => setType(value)}>
            {POST_TYPE_LABELS[value]}
          </button>
        ))}
      </div>
      <p className={styles.hint}>{TYPE_HINTS[type]}</p>
      {type === "JOURNAL" ? (
        journal ? (
          <div>
            <VerifiedAttachment attachment={{ kind: "journal", ...journal }} />
            <button type="button" className={styles.action} style={{ marginTop: "0.3rem" }} onClick={() => setJournal(null)}>
              Bỏ phần hoạt động
            </button>
          </div>
        ) : (
          <div className={styles.row} style={{ justifyContent: "flex-start" }}>
            <span className={styles.hint}>Tạo từ bài đã làm:</span>
            <button type="button" className={styles.chip} disabled={journalState.kind === "loading"} onClick={() => loadActivity(0)}>
              Hôm nay
            </button>
            <button type="button" className={styles.chip} disabled={journalState.kind === "loading"} onClick={() => loadActivity(1)}>
              Hôm qua
            </button>
            {journalState.kind === "empty" || journalState.kind === "error" ? <span className={styles.hint}>{journalState.message}</span> : null}
          </div>
        )
      ) : null}
      {fromActivity ? null : (
      <input
        className={styles.input}
        placeholder={needsTitle ? "Tiêu đề (bắt buộc)" : "Tiêu đề (không bắt buộc)"}
        maxLength={160}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-label="Tiêu đề"
      />
      )}
      <textarea
        className={styles.textarea}
        placeholder="Nội dung…"
        maxLength={20000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        aria-label="Nội dung"
      />
      {tags.length ? (
        <div>
          <p className={styles.hint}>Chủ đề (tối đa {MAX_TAGS})</p>
          <div className={`${styles.chips} mt-2`}>
            {tags.map((tag) => (
              <button key={tag.slug} type="button" className={styles.chip} aria-pressed={chosen.includes(tag.slug)} onClick={() => toggleTag(tag.slug)}>
                #{tag.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
      <div className={styles.row}>
        <label className={styles.hint} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
          <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
          Chỉ mình tôi xem
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="button" className={styles.secondary} onClick={reset}>
            Huỷ
          </button>
          <button type="button" className={styles.primary} disabled={!canSend} onClick={send}>
            {state.kind === "sending" ? "Đang đăng…" : "Đăng bài"}
          </button>
        </div>
      </div>
    </section>
  );
}
