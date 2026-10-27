"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { avatarSrc, listPosts, listTags, type FeedQuery, type FeedSort, type Post, type PostType, type Tag, type WritablePostType } from "../../lib/api/communityClient";
import { POST_TYPE_LABELS, SORT_LABELS } from "./communityLabels";
import { PostCard } from "./PostParts";
import { PostComposer } from "./PostComposer";
import styles from "./Community.module.css";
import look from "./CommunityFeed.module.css";

const QUICK_START: { type: WritablePostType; icon: string; label: string }[] = [
  { type: "QUESTION", icon: "❓", label: "Đặt câu hỏi" },
  { type: "JOURNAL", icon: "📓", label: "Nhật ký học" },
  { type: "EXPERIENCE", icon: "💡", label: "Kinh nghiệm thi" },
];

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
  const [composing, setComposing] = useState<WritablePostType | null>(null);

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


  const me = account.status === "signed-in" ? account.account : null;
  const myAvatar = me ? avatarSrc({ id: me.id, displayName: me.displayName ?? "", avatarUrl: me.avatarUrl }) : null;

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={look.container}>
          <section className={look.hero}>
            <div className={look.heroBubbles} aria-hidden="true">
              <span>💬</span>
              <span>📚</span>
              <span>🎯</span>
            </div>
            <div className={look.heroText}>
              <p className={look.kicker}>Cộng đồng IELTS Water</p>
              <h1 className={look.title}>Học IELTS cùng nhau</h1>
              <p className={look.lead}>Hỏi điều bạn còn vướng, chia sẻ cách bạn học, ghi lại hành trình lên band.</p>
            </div>
            {signedIn ? (
              <button type="button" className={look.heroButton} onClick={() => setComposing("STATUS")}>
                ✏️ Đăng bài
              </button>
            ) : account.status === "signed-out" ? (
              <Link href="/login" className={look.heroButton}>
                Đăng nhập để tham gia
              </Link>
            ) : null}
          </section>

          <div className={look.layout}>
            <div className={look.feed}>
              {signedIn ? (
                composing ? (
                  <PostComposer
                    key={composing}
                    tags={tags}
                    defaultOpen
                    initialType={composing}
                    onClose={() => setComposing(null)}
                    onPosted={(post) => {
                      setComposing(null);
                      if (feed.kind === "ready") setFeed({ ...feed, items: [post, ...feed.items] });
                    }}
                  />
                ) : (
                  <div className={look.start}>
                    <button type="button" className={look.startPrompt} onClick={() => setComposing("STATUS")}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
                      {myAvatar ? <img src={myAvatar} alt="" className={look.startAvatar} /> : <span className={look.startAvatar}>{(me?.displayName ?? "B").charAt(0).toUpperCase()}</span>}
                      <span>Hôm nay bạn học được gì?</span>
                    </button>
                    <div className={look.quick}>
                      {QUICK_START.map((entry) => (
                        <button key={entry.type} type="button" className={look.quickButton} onClick={() => setComposing(entry.type)}>
                          <span aria-hidden="true">{entry.icon}</span> {entry.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              ) : null}

              <div className={look.filters}>
                <div className={look.tabs} role="tablist" aria-label="Sắp xếp">
                  {SORTS.map((value) => (
                    <button key={value} type="button" role="tab" aria-selected={sort === value} className={look.tab} onClick={() => setParam("sort", value === "new" ? null : value)}>
                      {SORT_LABELS[value]}
                    </button>
                  ))}
                </div>
                <div className={look.filterTools}>
                  {sort === "top" ? (
                    <select className={look.select} aria-label="Khoảng thời gian" value={period} onChange={(event) => setParam("period", event.target.value === "week" ? null : event.target.value)}>
                      <option value="week">Tuần này</option>
                      <option value="month">Tháng này</option>
                      <option value="all">Mọi lúc</option>
                    </select>
                  ) : null}
                  <select className={look.select} aria-label="Loại bài" value={type ?? ""} onChange={(event) => setParam("type", event.target.value || null)}>
                    <option value="">Mọi loại bài</option>
                    {TYPES.map((value) => (
                      <option key={value} value={value}>
                        {POST_TYPE_LABELS[value]}
                      </option>
                    ))}
                  </select>
                  <form
                    className={look.searchForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      setParam("q", search.trim().length >= 2 ? search.trim() : null);
                    }}
                  >
                    <input className={look.search} type="search" placeholder="🔍 Tìm bài viết…" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm bài viết" />
                  </form>
                </div>
              </div>

              <div className={look.tagRow} role="group" aria-label="Chủ đề">
                <button type="button" className={look.tagChip} aria-pressed={!tag} onClick={() => setParam("tag", null)}>
                  Tất cả
                </button>
                {tags.map((entry) => (
                  <button key={entry.slug} type="button" className={look.tagChip} aria-pressed={tag === entry.slug} title={entry.description ?? undefined} onClick={() => setParam("tag", tag === entry.slug ? null : entry.slug)}>
                    #{entry.label}
                  </button>
                ))}
              </div>

              {saved || q ? (
                <div className={styles.chips}>
                  {saved ? (
                    <button type="button" className={styles.chip} aria-pressed="true" onClick={() => setParam("saved", null)}>
                      ★ Bài đã lưu ✕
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

              {feed.kind === "loading" ? (
                <>
                  <div className={look.skeleton} />
                  <div className={look.skeleton} />
                </>
              ) : null}
              {feed.kind === "error" ? <p className={styles.error}>Chưa tải được bảng tin. Hãy kiểm tra kết nối và thử lại.</p> : null}
              {feed.kind === "ready" && feed.items.length === 0 ? (
                <div className={look.empty}>
                  <span aria-hidden="true">{saved ? "🔖" : q || tag || type ? "🔎" : "🌱"}</span>
                  <p className={look.emptyTitle}>{saved ? "Chưa có bài đã lưu" : q || tag || type ? "Không có bài phù hợp" : "Bảng tin còn trống"}</p>
                  <p className={look.emptyText}>{saved ? "Bấm ☆ Lưu ở một bài để đọc lại sau." : q || tag || type ? "Thử bỏ bớt bộ lọc." : "Hãy là người đầu tiên đặt câu hỏi hoặc chia sẻ nhật ký học."}</p>
                  {signedIn && !saved ? (
                    <button type="button" className={look.heroButton} onClick={() => setComposing("QUESTION")}>
                      ❓ Đặt câu hỏi đầu tiên
                    </button>
                  ) : null}
                </div>
              ) : null}
              {feed.kind === "ready" ? feed.items.map((post) => <PostCard key={post.id} post={post} signedIn={signedIn} />) : null}
              {feed.kind === "ready" && feed.nextCursor ? (
                <button type="button" className={styles.secondary} style={{ alignSelf: "center" }} onClick={loadMore} disabled={feed.loadingMore}>
                  {feed.loadingMore ? "Đang tải…" : "Xem thêm"}
                </button>
              ) : null}
            </div>

            <aside className={look.side}>
              {me ? (
                <div className={look.sideCard}>
                  <div className={look.meRow}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
                    {myAvatar ? <img src={myAvatar} alt="" className={look.meAvatar} /> : <span className={look.meAvatar}>{(me.displayName ?? "B").charAt(0).toUpperCase()}</span>}
                    <div>
                      <p className={look.meName}>{me.displayName || "Bạn"}</p>
                      <Link href={`/community/users/${me.id}`} className={look.meLink}>
                        Xem trang của tôi →
                      </Link>
                    </div>
                  </div>
                  <div className={look.meLinks}>
                    <button type="button" className={look.meButton} aria-pressed={saved} onClick={() => setParam("saved", saved ? null : "true")}>
                      <span aria-hidden="true">🔖</span> Đã lưu
                    </button>
                    <Link href="/community/achievements" className={look.meButton}>
                      <span aria-hidden="true">🏅</span> Thành tích
                    </Link>
                  </div>
                </div>
              ) : null}
              <Link href="/arena" className={look.promo}>
                <span className={look.promoGlow} aria-hidden="true" />
                <span className={look.promoKicker}>⚔️ IELTS Arena</span>
                <span className={look.promoTitle}>Đấu từ vựng 1v1</span>
                <span className={look.promoText}>10 câu, 15 giây — thắng để leo bảng xếp hạng.</span>
                <span className={look.promoButton}>Vào trận →</span>
              </Link>
              <p className={look.rules}>Hãy tôn trọng nhau. Nội dung vi phạm có thể bị báo cáo và ẩn bởi đội kiểm duyệt.</p>
            </aside>
          </div>
        </div>
      </div>
    </ProductShell>
  );
}
