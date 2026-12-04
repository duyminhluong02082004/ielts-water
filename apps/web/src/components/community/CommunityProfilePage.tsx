"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { getPublicProfile, listBlocked, listPosts, setBlocked, type Post, type PublicProfile } from "../../lib/api/communityClient";
import { AuthorAvatar, PostCard } from "./PostParts";
import { UserReportDialog } from "./UserReportDialog";
import styles from "./Community.module.css";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; profile: PublicProfile; posts: Post[]; nextCursor: string | null };

/**
 * SOC-01 — /community/users/[userId]: a learner's public face — name,
 * picture, when they joined and their posts. On your own page your private
 * journal entries show too (only to you).
 */
export function CommunityProfilePage({ userId }: { userId: string }) {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const isSelf = account.status === "signed-in" && account.account.id === userId;
  const [state, setState] = useState<State>({ kind: "loading" });
  const [blocked, setBlockedState] = useState(false);
  const [reporting, setReporting] = useState(false);

  const sessionKey = account.status === "signed-in" ? account.account.id : account.status;
  useEffect(() => {
    if (sessionKey === "loading") return;
    let cancelled = false;
    const load = async () => {
      const [profile, posts, blocks] = await Promise.all([
        getPublicProfile(userId),
        listPosts({ author: userId }),
        sessionKey !== "signed-out" ? listBlocked() : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setBlockedState(Boolean(blocks?.ok && blocks.data.some((entry) => entry.id === userId)));
      if (!profile.ok) setState(profile.status === 404 ? { kind: "missing" } : { kind: "error" });
      else setState({ kind: "ready", profile: profile.data, posts: posts.ok ? posts.data.items : [], nextCursor: posts.ok ? posts.data.nextCursor : null });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, sessionKey]);

  const toggleBlock = async () => {
    const next = !blocked;
    if (next && !window.confirm("Chặn người này? Bạn sẽ không thấy bài viết và bình luận của họ, và họ không thể bình luận bài của bạn.")) return;
    const result = await setBlocked(userId, next);
    if (result.ok) setBlockedState(next);
  };

  const loadMore = async () => {
    if (state.kind !== "ready" || !state.nextCursor) return;
    const result = await listPosts({ author: userId, cursor: state.nextCursor });
    if (result.ok) setState({ ...state, posts: [...state.posts, ...result.data.items], nextCursor: result.data.nextCursor });
  };

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <Link href="/community" className={styles.readMore} style={{ marginTop: 0 }}>
            ← Cộng đồng
          </Link>
          {state.kind === "loading" ? <p className={styles.empty}>Đang tải…</p> : null}
          {state.kind === "missing" ? <p className={styles.empty}>Không tìm thấy người dùng này.</p> : null}
          {state.kind === "error" ? <p className={`${styles.error} mt-4`}>Chưa tải được hồ sơ. Hãy thử lại.</p> : null}
          {state.kind === "ready" ? (
            <div className="mt-4 flex flex-col gap-4">
              <section className={`${styles.card} ${styles.row}`} style={{ justifyContent: "flex-start", gap: "1rem" }}>
                <AuthorAvatar author={state.profile} large />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h1 className={styles.postTitle} style={{ marginTop: 0, fontSize: "1.35rem" }}>
                    {state.profile.displayName}
                  </h1>
                  <p className={styles.hint}>
                    Tham gia {new Date(state.profile.joinedAt).toLocaleDateString("vi-VN")} · {state.profile.posts} bài viết công khai
                  </p>
                </div>
                {signedIn && !isSelf ? (
                  <div style={{ display: "flex", gap: "0.4rem" }}>
                    <button type="button" className={styles.secondary} onClick={() => setReporting(true)}>
                      Báo cáo người dùng
                    </button>
                    <button type="button" className={styles.secondary} onClick={toggleBlock}>
                      {blocked ? "Bỏ chặn" : "Chặn"}
                    </button>
                  </div>
                ) : null}
              </section>
              {blocked ? <p className={styles.notice}>Bạn đã chặn người này. Bài viết của họ sẽ không hiện trong bảng tin của bạn.</p> : null}
              {state.posts.length === 0 ? (
                <div className={styles.card}>
                  <p className={styles.empty}>{isSelf ? "Bạn chưa đăng bài nào." : "Người này chưa đăng bài nào."}</p>
                </div>
              ) : (
                state.posts.map((post) => <PostCard key={post.id} post={post} signedIn={signedIn} />)
              )}
              {state.nextCursor ? (
                <button type="button" className={styles.secondary} style={{ alignSelf: "center" }} onClick={loadMore}>
                  Xem thêm
                </button>
              ) : null}
            </div>
          ) : null}
          {reporting ? <UserReportDialog targetId={userId} onClose={() => setReporting(false)} /> : null}
        </div>
      </div>
    </ProductShell>
  );
}
