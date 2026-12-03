"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { formatRelativeTime } from "../progress/progressLabels";
import { communityContactText, createComment, deleteComment, deletePost, getPost, listComments, voteComment, type Comment, type Post } from "../../lib/api/communityClient";
import { AuthorAvatar, PostCard, ReportDialog, VoteControl } from "./PostParts";
import styles from "./Community.module.css";

type Load<T> = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; data: T };

/** SOC-01 — /community/posts/[postId]: the whole post and its discussion. */
export function PostDetailPage({ postId }: { postId: string }) {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const router = useRouter();
  const [post, setPost] = useState<Load<Post>>({ kind: "loading" });
  const [comments, setComments] = useState<Load<Comment[]>>({ kind: "loading" });

  const reloadComments = useCallback(async () => {
    const [result, postResult] = await Promise.all([listComments(postId), getPost(postId)]);
    setComments(result.ok ? { kind: "ready", data: result.data } : { kind: "error" });
    if (postResult.ok) setPost({ kind: "ready", data: postResult.data });
  }, [postId]);

  // Re-read when the session settles: what a viewer sees (their vote, a private post) depends on it.
  const sessionKey = account.status === "signed-in" ? account.account.id : account.status;
  useEffect(() => {
    if (sessionKey === "loading") return;
    let cancelled = false;
    const load = async () => {
      const [postResult, commentResult] = await Promise.all([getPost(postId), listComments(postId)]);
      if (cancelled) return;
      setPost(postResult.ok ? { kind: "ready", data: postResult.data } : postResult.status === 404 ? { kind: "missing" } : { kind: "error" });
      setComments(commentResult.ok ? { kind: "ready", data: commentResult.data } : { kind: "error" });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [postId, sessionKey]);

  const removePost = async () => {
    if (!window.confirm("Xoá bài viết này? Không thể hoàn tác.")) return;
    const result = await deletePost(postId);
    if (result.ok) router.push("/community");
  };

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <Link href="/community" className={styles.readMore} style={{ marginTop: 0 }}>
            ← Cộng đồng
          </Link>
          <div className="mt-4 flex flex-col gap-4">
            {post.kind === "loading" ? <p className={styles.empty}>Đang tải bài viết…</p> : null}
            {post.kind === "missing" ? (
              <div className={styles.card}>
                <p className={styles.empty}>Bài viết không tồn tại, đã bị xoá hoặc bạn không có quyền xem.</p>
              </div>
            ) : null}
            {post.kind === "error" ? (
              <div className={styles.card}>
                <p className={styles.error}>Chưa tải được bài viết. Hãy thử lại.</p>
              </div>
            ) : null}
            {post.kind === "ready" ? (
              <>
                <PostCard key={`${post.data.id}:${sessionKey}`} post={post.data} signedIn={signedIn} full>
                  {post.data.viewer.isAuthor ? (
                    <button type="button" className={`${styles.action} ${styles.danger}`} onClick={removePost}>
                      Xoá bài
                    </button>
                  ) : null}
                </PostCard>
                <section id="comments" className={`${styles.card} ${styles.comments}`} aria-label="Bình luận">
                  <p className={styles.cardTitle}>{post.data.commentCount} bình luận</p>
                  {signedIn ? (
                    <CommentForm postId={postId} onPosted={reloadComments} />
                  ) : account.status === "signed-out" ? (
                    <p className={styles.hint}>
                      <Link href="/login" className={styles.readMore} style={{ marginTop: 0 }}>
                        Đăng nhập
                      </Link>{" "}
                      để tham gia thảo luận.
                    </p>
                  ) : null}
                  {comments.kind === "error" ? <p className={styles.error}>Chưa tải được bình luận.</p> : null}
                  {comments.kind === "ready" && comments.data.length === 0 ? <p className={styles.hint}>Chưa có bình luận nào.</p> : null}
                  {comments.kind === "ready"
                    ? comments.data.map((comment) => (
                        <CommentItem key={comment.id} comment={comment} postId={postId} signedIn={signedIn} onChanged={reloadComments} />
                      ))
                    : null}
                </section>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </ProductShell>
  );
}

function CommentForm({ postId, parentId, onPosted, onCancel }: { postId: string; parentId?: string; onPosted: () => void; onCancel?: () => void }) {
  const [body, setBody] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    setState({ kind: "sending" });
    const result = await createComment(postId, body, parentId);
    if (result.ok) {
      setBody("");
      setState({ kind: "idle" });
      onPosted();
      onCancel?.();
    } else {
      setState({
        kind: "error",
        message: result.code === "CONTACT_INFO" ? communityContactText(result.details) : result.status === 429 ? "Bạn bình luận hơi nhanh. Hãy đợi một lúc." : result.status === 403 ? "Bạn không thể bình luận bài này." : "Chưa gửi được bình luận. Hãy thử lại.",
      });
    }
  };

  return (
    <div className={styles.composer}>
      <textarea
        className={styles.textarea}
        style={{ minHeight: parentId ? "4rem" : "5rem" }}
        maxLength={4000}
        placeholder={parentId ? "Viết câu trả lời…" : "Viết bình luận…"}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        aria-label={parentId ? "Câu trả lời" : "Bình luận"}
      />
      {state.kind === "error" ? <p className={styles.error}>{state.message}</p> : null}
      <div className={styles.row}>
        <span />
        <div style={{ display: "flex", gap: "0.5rem" }}>
          {onCancel ? (
            <button type="button" className={styles.secondary} onClick={onCancel}>
              Huỷ
            </button>
          ) : null}
          <button type="button" className={styles.primary} disabled={!body.trim() || state.kind === "sending"} onClick={send}>
            {state.kind === "sending" ? "Đang gửi…" : parentId ? "Trả lời" : "Bình luận"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CommentItem({ comment, postId, signedIn, onChanged, isReply = false }: { comment: Comment; postId: string; signedIn: boolean; onChanged: () => void; isReply?: boolean }) {
  const [replying, setReplying] = useState(false);
  const [reporting, setReporting] = useState(false);

  const remove = async () => {
    if (!window.confirm("Xoá bình luận này?")) return;
    const result = await deleteComment(comment.id);
    if (result.ok) onChanged();
  };

  return (
    <div className={styles.comment}>
      {comment.removed ? (
        <p className={styles.removed}>Bình luận này đã bị gỡ.</p>
      ) : (
        <div style={{ display: "flex", gap: "0.6rem" }}>
          <VoteControl
            vote={comment.viewer.vote}
            score={comment.score}
            disabled={!signedIn || comment.viewer.isAuthor}
            onVote={async (value) => {
              const result = await voteComment(comment.id, value);
              return result.ok ? result.data : null;
            }}
          />
          <div className={styles.postMain}>
            <div className={styles.meta}>
              {comment.author ? (
                <Link href={`/community/users/${comment.author.id}`} className={styles.authorLink}>
                  <AuthorAvatar author={comment.author} />
                  {comment.author.displayName}
                </Link>
              ) : null}
              <span aria-hidden="true">·</span>
              <time dateTime={comment.createdAt}>{formatRelativeTime(comment.createdAt)}</time>
              {comment.editedAt ? <span>(đã sửa)</span> : null}
            </div>
            <p className={styles.body}>{comment.body}</p>
            <div className={styles.actions} style={{ marginTop: "0.3rem" }}>
              {signedIn && !isReply ? (
                <button type="button" className={styles.action} onClick={() => setReplying((value) => !value)}>
                  Trả lời
                </button>
              ) : null}
              {signedIn && !comment.viewer.isAuthor ? (
                <button type="button" className={styles.action} onClick={() => setReporting(true)}>
                  Báo cáo
                </button>
              ) : null}
              {comment.viewer.isAuthor ? (
                <button type="button" className={`${styles.action} ${styles.danger}`} onClick={remove}>
                  Xoá
                </button>
              ) : null}
            </div>
            {replying ? <CommentForm postId={postId} parentId={comment.id} onPosted={onChanged} onCancel={() => setReplying(false)} /> : null}
          </div>
        </div>
      )}
      {comment.replies.length ? (
        <div className={styles.replies}>
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} postId={postId} signedIn={signedIn} onChanged={onChanged} isReply />
          ))}
        </div>
      ) : null}
      {reporting ? <ReportDialog targetType="COMMENT" targetId={comment.id} onClose={() => setReporting(false)} /> : null}
    </div>
  );
}
