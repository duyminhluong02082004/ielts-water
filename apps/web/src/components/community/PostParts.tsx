"use client";

import Link from "next/link";
import { useState } from "react";
import { formatRelativeTime } from "../progress/progressLabels";
import {
  avatarSrc,
  bookmarkPost,
  reportContent,
  votePost,
  type Author,
  type Post,
  type ContentReportTarget,
  type ReportReason,
  type Vote,
} from "../../lib/api/communityClient";
import { CONTENT_REPORT_REASONS, POST_TYPE_LABELS, REPORT_REASON_LABELS } from "./communityLabels";
import { VerifiedAttachment } from "./VerifiedAttachment";
import styles from "./Community.module.css";

export function AuthorAvatar({ author, large = false }: { author: Author | null; large?: boolean }) {
  const src = avatarSrc(author);
  const className = `${styles.avatar} ${large ? styles.avatarLarge : ""}`;
  // eslint-disable-next-line @next/next/no-img-element -- served by the API, not by next/image
  if (src) return <img src={src} alt="" className={className} />;
  return (
    <span className={className} aria-hidden="true">
      {(author?.displayName ?? "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function AuthorLine({ post }: { post: Post }) {
  return (
    <div className={styles.meta}>
      <Link href={`/community/users/${post.author.id}`} className={styles.authorLink}>
        <AuthorAvatar author={post.author} />
        {post.author.displayName}
      </Link>
      <span aria-hidden="true">·</span>
      <time dateTime={post.createdAt}>{formatRelativeTime(post.createdAt)}</time>
      {post.editedAt ? <span>(đã sửa)</span> : null}
      <span className={styles.typeBadge} data-type={post.type}>
        {POST_TYPE_LABELS[post.type]}
      </span>
      {post.visibility === "PRIVATE" ? <span className={`${styles.flag} ${styles.flagPrivate}`}>Chỉ mình tôi</span> : null}
      {post.moderationStatus === "HIDDEN" ? <span className={`${styles.flag} ${styles.flagHidden}`}>Đã bị ẩn bởi kiểm duyệt</span> : null}
    </div>
  );
}

function Arrow({ up }: { up: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {up ? <path d="m18 15-6-6-6 6" /> : <path d="m6 9 6 6 6-6" />}
    </svg>
  );
}

/**
 * Up / down with the server's count. The click shows at once and is
 * replaced by what the server answers; on failure it goes back.
 */
export function VoteControl({
  vote,
  score,
  disabled,
  onVote,
}: {
  vote: Vote;
  score: number;
  disabled: boolean;
  onVote: (value: Vote) => Promise<{ score: number; vote: Vote } | null>;
}) {
  const [state, setState] = useState({ vote, score });
  const [busy, setBusy] = useState(false);
  const cast = async (direction: 1 | -1) => {
    if (busy || disabled) return;
    const next: Vote = state.vote === direction ? 0 : direction;
    const previous = state;
    setState({ vote: next, score: state.score - state.vote + next });
    setBusy(true);
    const result = await onVote(next);
    setBusy(false);
    setState(result ?? previous);
  };
  return (
    <div className={styles.votes}>
      <button type="button" className={`${styles.voteButton} ${styles.up}`} aria-disabled={disabled} aria-pressed={state.vote === 1} aria-label="Hữu ích" title={disabled ? "Đăng nhập để bình chọn" : "Hữu ích"} onClick={() => cast(1)}>
        <Arrow up />
      </button>
      <span className={styles.score} aria-label={`${state.score} điểm`}>
        {state.score}
      </span>
      <button type="button" className={`${styles.voteButton} ${styles.down}`} aria-disabled={disabled} aria-pressed={state.vote === -1} aria-label="Không hữu ích" title={disabled ? "Đăng nhập để bình chọn" : "Không hữu ích"} onClick={() => cast(-1)}>
        <Arrow up={false} />
      </button>
    </div>
  );
}

export function PostCard({ post, signedIn, full = false, children }: { post: Post; signedIn: boolean; full?: boolean; children?: React.ReactNode }) {
  const [saved, setSaved] = useState(post.viewer.bookmarked);
  const [reporting, setReporting] = useState(false);
  const canVote = signedIn && !post.viewer.isAuthor && post.moderationStatus === "VISIBLE";
  const href = `/community/posts/${post.id}`;

  const toggleSave = async () => {
    const next = !saved;
    setSaved(next);
    const result = await bookmarkPost(post.id, next);
    if (!result.ok) setSaved(!next);
  };

  return (
    <article className={`${styles.card} ${styles.post}`}>
      <VoteControl
        vote={post.viewer.vote}
        score={post.score}
        disabled={!canVote}
        onVote={async (value) => {
          const result = await votePost(post.id, value);
          return result.ok ? { score: result.data.score, vote: result.data.vote } : null;
        }}
      />
      <div className={styles.postMain}>
        <AuthorLine post={post} />
        {post.title ? (
          full ? <h1 className={styles.postTitle}>{post.title}</h1> : (
            <h2 className={styles.postTitle}>
              <Link href={href}>{post.title}</Link>
            </h2>
          )
        ) : null}
        <p className={styles.body}>{post.body}</p>
        <VerifiedAttachment attachment={post.attachment} />
        {!full && post.truncated ? (
          <Link href={href} className={styles.readMore}>
            Đọc tiếp →
          </Link>
        ) : null}
        {post.tags.length ? (
          <div className={styles.tagRow}>
            {post.tags.map((tag) => (
              <Link key={tag.slug} href={`/community?tag=${tag.slug}`} className={styles.tag}>
                #{tag.label}
              </Link>
            ))}
          </div>
        ) : null}
        <div className={styles.actions}>
          {full ? null : (
            <Link href={`${href}#comments`} className={styles.action}>
              💬 {post.commentCount} bình luận
            </Link>
          )}
          {signedIn ? (
            <button type="button" className={styles.action} aria-pressed={saved} onClick={toggleSave}>
              {saved ? "★ Đã lưu" : "☆ Lưu"}
            </button>
          ) : null}
          {signedIn && !post.viewer.isAuthor ? (
            <button type="button" className={styles.action} onClick={() => setReporting(true)}>
              Báo cáo
            </button>
          ) : null}
          {children}
        </div>
      </div>
      {reporting ? <ReportDialog targetType="POST" targetId={post.id} onClose={() => setReporting(false)} /> : null}
    </article>
  );
}

const REASONS: ReportReason[] = CONTENT_REPORT_REASONS;

export function ReportDialog({ targetType, targetId, onClose }: { targetType: ContentReportTarget; targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    if (!reason) return;
    setState({ kind: "sending" });
    const result = await reportContent({ targetType, targetId, reason, details: details.trim() || undefined });
    if (result.ok) setState({ kind: "sent" });
    else if (result.code === "ALREADY_REPORTED") setState({ kind: "error", message: "Bạn đã báo cáo nội dung này rồi. Đội kiểm duyệt sẽ xem xét." });
    else if (result.status === 429) setState({ kind: "error", message: "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai." });
    else setState({ kind: "error", message: "Chưa gửi được báo cáo. Hãy thử lại." });
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="report-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="report-title" className={styles.postTitle}>
          Báo cáo nội dung
        </h2>
        {state.kind === "sent" ? (
          <>
            <p className={`${styles.notice} mt-3`}>Cảm ơn bạn. Đội kiểm duyệt sẽ xem xét — người bị báo cáo không biết ai đã báo cáo.</p>
            <div className={`${styles.row} mt-4`}>
              <span />
              <button type="button" className={styles.primary} onClick={onClose}>
                Đóng
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.radioList} role="radiogroup" aria-label="Lý do">
              {REASONS.map((value) => (
                <label key={value} className={styles.radio}>
                  <input type="radio" name="report-reason" checked={reason === value} onChange={() => setReason(value)} />
                  {REPORT_REASON_LABELS[value]}
                </label>
              ))}
            </div>
            <textarea
              className={`${styles.textarea} mt-3`}
              style={{ minHeight: "4.5rem" }}
              maxLength={1000}
              placeholder="Thêm chi tiết (không bắt buộc)"
              value={details}
              onChange={(event) => setDetails(event.target.value)}
            />
            {state.kind === "error" ? <p className={`${styles.error} mt-3`}>{state.message}</p> : null}
            <div className={`${styles.row} mt-4`}>
              <button type="button" className={styles.secondary} onClick={onClose}>
                Huỷ
              </button>
              <button type="button" className={styles.primary} disabled={!reason || state.kind === "sending"} onClick={send}>
                {state.kind === "sending" ? "Đang gửi…" : "Gửi báo cáo"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
