"use client";

import { useState } from "react";
import { createPost, type Post, type Tag, type WritablePostType } from "../../lib/api/communityClient";
import { POST_TYPE_LABELS, TYPE_HINTS, WRITABLE_TYPES } from "./communityLabels";
import styles from "./Community.module.css";

const MAX_TAGS = 5;

/** SOC-01 — write a post. Only the server decides the author and the score. */
export function PostComposer({ tags, onPosted }: { tags: Tag[]; onPosted: (post: Post) => void }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<WritablePostType>("STATUS");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [isPrivate, setPrivate] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const needsTitle = type === "BLOG";
  const canSend = body.trim().length > 0 && (!needsTitle || title.trim().length >= 3) && state.kind !== "sending";

  const toggleTag = (slug: string) =>
    setChosen((current) => (current.includes(slug) ? current.filter((value) => value !== slug) : current.length >= MAX_TAGS ? current : [...current, slug]));

  const reset = () => {
    setTitle("");
    setBody("");
    setChosen([]);
    setPrivate(false);
    setState({ kind: "idle" });
    setOpen(false);
  };

  const send = async () => {
    setState({ kind: "sending" });
    const result = await createPost({
      type,
      title: title.trim() ? title.trim() : undefined,
      body,
      tags: chosen,
      visibility: isPrivate ? "PRIVATE" : "PUBLIC",
    });
    if (result.ok) {
      onPosted(result.data);
      reset();
    } else if (result.status === 429) {
      setState({ kind: "error", message: "Bạn đăng bài hơi nhanh. Hãy đợi một lúc rồi đăng tiếp." });
    } else if (result.status === 400 && title.trim() && title.trim().length < 3) {
      setState({ kind: "error", message: "Tiêu đề cần ít nhất 3 ký tự." });
    } else {
      setState({ kind: "error", message: "Chưa đăng được bài. Hãy thử lại." });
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
      <input
        className={styles.input}
        placeholder={needsTitle ? "Tiêu đề (bắt buộc)" : "Tiêu đề (không bắt buộc)"}
        maxLength={160}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        aria-label="Tiêu đề"
      />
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
