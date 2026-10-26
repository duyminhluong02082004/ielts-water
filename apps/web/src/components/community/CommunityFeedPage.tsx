"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listPosts, listTags, type FeedQuery, type FeedSort, type Post, type PostType, type Tag } from "../../lib/api/communityClient";
import { POST_TYPE_LABELS, SORT_LABELS } from "./communityLabels";
import { PostCard } from "./PostParts";
import { PostComposer } from "./PostComposer";
import styles from "./Community.module.css";

type FeedState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: Post[]; nextCursor: string | null; loadingMore: boolean };

const SORTS: FeedSort[] = ["new", "top", "active"];
const TYPES: PostType[] = ["QUESTION", "BLOG", "JOURNAL", "RESOURCE", "EXPERIENCE", "STATUS"];

/**
 * SOC-01 — /community: the feed. Anyone can read; posting, voting and
 * saving need an account. Filters live in the URL so a filtered feed can be
 * shared and survives a reload.
 */
export function CommunityFeedPage() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const sort = (SORTS.includes(params.get("sort") as FeedSort) ? params.get("sort") : "new") as FeedSort;
  const tag = params.get("tag") ?? undefined;
  const type = (TYPES.includes(params.get("type") as PostType) ? params.get("type") : undefined) as PostType | undefined;
  const q = params.get("q") ?? undefined;
  const saved = params.get("saved") === "true";
  const period = (["week", "month", "all"].includes(params.get("period") ?? "") ? params.get("period") : "week") as "week" | "month" | "all";

  const [tags, setTags] = useState<Tag[]>([]);
  const [feed, setFeed] = useState<FeedState>({ kind: "loading" });
  const [search, setSearch] = useState(q ?? "");

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  useEffect(() => {
    let cancelled = false;
    listTags().then((result) => {
      if (!cancelled && result.ok) setTags(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const query: FeedQuery = { sort, period: sort === "top" ? period : undefined, tag, type, q: q && q.length >= 2 ? q : undefined, saved };
  const queryKey = JSON.stringify(query);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setFeed({ kind: "loading" });
      const result = await listPosts(JSON.parse(queryKey) as FeedQuery);
      if (cancelled) return;
      setFeed(result.ok ? { kind: "ready", items: result.data.items, nextCursor: result.data.nextCursor, loadingMore: false } : { kind: "error" });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [queryKey]);

  const loadMore = async () => {
    if (feed.kind !== "ready" || !feed.nextCursor || feed.loadingMore) return;
    setFeed({ ...feed, loadingMore: true });
    const result = await listPosts({ ...(JSON.parse(queryKey) as FeedQuery), cursor: feed.nextCursor });
    setFeed((current) =>
      current.kind !== "ready"
        ? current
        : result.ok
          ? { kind: "ready", items: [...current.items, ...result.data.items], nextCursor: result.data.nextCursor, loadingMore: false }
          : { ...current, loadingMore: false },
    );
  };

  const activeTag = tags.find((entry) => entry.slug === tag);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>Cộng đồng</p>
          <h1 className={styles.h1}>Học IELTS cùng nhau</h1>
          <p className={styles.lead}>Hỏi đáp, chia sẻ kinh nghiệm và nhật ký học. Hãy tôn trọng nhau — nội dung vi phạm có thể bị báo cáo và ẩn bởi đội kiểm duyệt.</p>

          <div className={styles.layout}>
            <div className={styles.feed}>
              {signedIn ? (
                <PostComposer
                  tags={tags}
                  onPosted={(post) => {
                    if (feed.kind === "ready") setFeed({ ...feed, items: [post, ...feed.items] });
                  }}
                />
              ) : account.status === "signed-out" ? (
                <div className={`${styles.card} ${styles.row}`}>
                  <span className={styles.hint} style={{ fontSize: "0.9rem" }}>
                    Đăng nhập để đăng bài, bình chọn và lưu bài viết.
                  </span>
                  <Link href="/login" className={styles.primary}>
                    Đăng nhập
                  </Link>
                </div>
              ) : null}

              <div className={styles.toolbar}>
                <div className={styles.segment} role="group" aria-label="Sắp xếp">
                  {SORTS.map((value) => (
                    <button key={value} type="button" className={styles.segmentButton} aria-pressed={sort === value} onClick={() => setParam("sort", value === "new" ? null : value)}>
                      {SORT_LABELS[value]}
                    </button>
                  ))}
                </div>
                {sort === "top" ? (
                  <select className={styles.select} aria-label="Khoảng thời gian" value={period} onChange={(event) => setParam("period", event.target.value === "week" ? null : event.target.value)}>
                    <option value="week">Tuần này</option>
                    <option value="month">Tháng này</option>
                    <option value="all">Mọi lúc</option>
                  </select>
                ) : null}
                <select className={styles.select} aria-label="Loại bài" value={type ?? ""} onChange={(event) => setParam("type", event.target.value || null)}>
                  <option value="">Mọi loại bài</option>
                  {TYPES.map((value) => (
                    <option key={value} value={value}>
                      {POST_TYPE_LABELS[value]}
                    </option>
                  ))}
                </select>
                <form
                  style={{ display: "contents" }}
                  onSubmit={(event) => {
                    event.preventDefault();
                    setParam("q", search.trim().length >= 2 ? search.trim() : null);
                  }}
                >
                  <input className={styles.search} type="search" placeholder="Tìm bài viết…" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm bài viết" />
                </form>
              </div>

              {activeTag || saved || q ? (
                <div className={styles.chips}>
                  {activeTag ? (
                    <button type="button" className={styles.chip} aria-pressed="true" onClick={() => setParam("tag", null)}>
                      #{activeTag.label} ✕
                    </button>
                  ) : null}
                  {saved ? (
                    <button type="button" className={styles.chip} aria-pressed="true" onClick={() => setParam("saved", null)}>
                      Bài đã lưu ✕
                    </button>
                  ) : null}
                  {q ? (
                    <button
                      type="button"
                      className={styles.chip}
                      aria-pressed="true"
                      onClick={() => {
                        setSearch("");
                        setParam("q", null);
                      }}
                    >
                      “{q}” ✕
                    </button>
                  ) : null}
                </div>
              ) : null}

              {feed.kind === "loading" ? <p className={styles.empty}>Đang tải bài viết…</p> : null}
              {feed.kind === "error" ? (
                <div className={styles.card}>
                  <p className={styles.error}>Chưa tải được bảng tin. Hãy kiểm tra kết nối và thử lại.</p>
                </div>
              ) : null}
              {feed.kind === "ready" && feed.items.length === 0 ? (
                <div className={styles.card}>
                  <p className={styles.empty}>
                    {saved ? "Bạn chưa lưu bài viết nào." : q || tag || type ? "Không có bài viết phù hợp với bộ lọc." : "Chưa có bài viết nào. Hãy là người đầu tiên chia sẻ!"}
                  </p>
                </div>
              ) : null}
              {feed.kind === "ready"
                ? feed.items.map((post) => <PostCard key={post.id} post={post} signedIn={signedIn} />)
                : null}
              {feed.kind === "ready" && feed.nextCursor ? (
                <button type="button" className={styles.secondary} style={{ alignSelf: "center" }} onClick={loadMore} disabled={feed.loadingMore}>
                  {feed.loadingMore ? "Đang tải…" : "Xem thêm"}
                </button>
              ) : null}
            </div>

            <aside className={styles.side}>
              {signedIn ? (
                <div className={styles.card}>
                  <p className={styles.cardTitle}>Của bạn</p>
                  <div className={`${styles.chips} mt-3`}>
                    <button type="button" className={styles.chip} aria-pressed={saved} onClick={() => setParam("saved", saved ? null : "true")}>
                      ★ Bài đã lưu
                    </button>
                    {account.status === "signed-in" ? (
                      <Link href={`/community/users/${account.account.id}`} className={styles.chip}>
                        Bài của tôi
                      </Link>
                    ) : null}
                    <Link href="/community/achievements" className={styles.chip}>
                      🏆 Thành tích
                    </Link>
                  </div>
                </div>
              ) : null}
              <div className={styles.card}>
                <p className={styles.cardTitle}>Chủ đề</p>
                <div className={`${styles.chips} mt-3`}>
                  {tags.map((entry) => (
                    <button key={entry.slug} type="button" className={styles.chip} aria-pressed={tag === entry.slug} title={entry.description ?? undefined} onClick={() => setParam("tag", tag === entry.slug ? null : entry.slug)}>
                      #{entry.label}
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </ProductShell>
  );
}
