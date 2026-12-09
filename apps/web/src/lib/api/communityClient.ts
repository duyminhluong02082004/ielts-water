import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/community and /api/v1/moderation (SOC-01).
 * Reading is public; everything else needs the session cookie. Scores and
 * counts always come back from the server — the client never computes them.
 */

export type PostType = "STATUS" | "BLOG" | "JOURNAL" | "QUESTION" | "RESOURCE" | "EXPERIENCE" | "ACHIEVEMENT";
export type WritablePostType = Exclude<PostType, "ACHIEVEMENT">;
export type Vote = -1 | 0 | 1;
export type FeedSort = "new" | "top" | "active";
export type ReportReason = "SPAM" | "HARASSMENT" | "MISINFORMATION" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER" | "SCAM" | "IMPERSONATION";
export type ReportTarget = "POST" | "COMMENT" | "USER";
/** Reports about a post or comment (a person is reported through adminClient.reportUser, with evidence). */
export type ContentReportTarget = "POST" | "COMMENT";

export type Author = { id: string; displayName: string; avatarUrl: string | null };
export type Tag = { slug: string; label: string; description?: string | null };

export type Post = {
  id: string;
  type: PostType;
  title: string | null;
  body: string;
  truncated: boolean;
  visibility: "PUBLIC" | "PRIVATE";
  moderationStatus: "VISIBLE" | "HIDDEN";
  author: Author;
  tags: Tag[];
  score: number;
  upvotes: number;
  downvotes: number;
  commentCount: number;
  createdAt: string;
  editedAt: string | null;
  attachment: PostAttachment | null;
  viewer: { vote: Vote; bookmarked: boolean; isAuthor: boolean; canModerate: boolean };
};

export type Comment = {
  id: string;
  parentId: string | null;
  body: string;
  removed: boolean;
  author: Author | null;
  score: number;
  createdAt: string;
  editedAt: string | null;
  viewer: { vote: Vote; isAuthor: boolean };
  replies: Comment[];
};

export type QueueItem = {
  targetType: ReportTarget;
  targetId: string;
  target: { title: string | null; body: string; author: { id: string; displayName: string } | null; moderationStatus: string | null; postId: string | null } | null;
  reports: {
    id: string;
    reason: ReportReason;
    details: string | null;
    createdAt: string;
    /** Staff only: screenshots (count) and in-platform references. */
    evidence: { images: number; refs: { kind: "POST" | "COMMENT" | "BOOKING"; id: string }[] };
    /** Only on reports about a person. */
    reporter: { id: string; displayName: string | null; email: string | null } | null;
  }[];
  firstReportedAt: string;
  /** The viewer may not see reports about this person (themselves, or staff for a moderator): a neutral notice, no data. */
  redacted: boolean;
  /** Reports about a person: their role and whether they are already locked (and by the system). */
  account: { role: string; suspended: boolean; automatic: boolean; banned: boolean } | null;
};

export type PublicProfile = Author & { joinedAt: string; posts: number };

export type Result<T> = { ok: true; data: T } | { ok: false; status: number | null; code?: string; message?: string; details?: Record<string, unknown> };

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null;
      return { ok: false, status: response.status, code: body?.error?.code, message: body?.error?.message, details: body?.error?.details };
    }
    if (response.status === 204) return { ok: true, data: undefined as T };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/** Builds an avatar URL that works through the same-origin proxy. */
export function avatarSrc(author: Author | null): string | null {
  return author?.avatarUrl ? `${getApiBaseUrl()}${author.avatarUrl}` : null;
}

export function listTags(): Promise<Result<Tag[]>> {
  return request("/community/tags");
}

export type FeedQuery = { sort?: FeedSort; period?: "week" | "month" | "all"; tag?: string; type?: PostType; q?: string; author?: string; saved?: boolean; cursor?: string };

export function listPosts(query: FeedQuery): Promise<Result<{ items: Post[]; nextCursor: string | null }>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "" || value === false) continue;
    params.set(key, String(value));
  }
  return request(`/community/posts?${params.toString()}`);
}

export function getPost(id: string): Promise<Result<Post>> {
  return request(`/community/posts/${encodeURIComponent(id)}`);
}

export function createPost(input: { type: WritablePostType; title?: string; body: string; tags: string[]; visibility: "PUBLIC" | "PRIVATE" }): Promise<Result<Post>> {
  return request("/community/posts", json("POST", input));
}

export function updatePost(id: string, input: { title?: string | null; body?: string; tags?: string[]; visibility?: "PUBLIC" | "PRIVATE" }): Promise<Result<Post>> {
  return request(`/community/posts/${encodeURIComponent(id)}`, json("PATCH", input));
}

export function deletePost(id: string): Promise<Result<void>> {
  return request(`/community/posts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function votePost(id: string, value: Vote): Promise<Result<{ score: number; upvotes: number; downvotes: number; vote: Vote }>> {
  return request(`/community/posts/${encodeURIComponent(id)}/vote`, json("PUT", { value }));
}

export function bookmarkPost(id: string, saved: boolean): Promise<Result<{ bookmarked: boolean }>> {
  return request(`/community/posts/${encodeURIComponent(id)}/bookmark`, json("PUT", { saved }));
}

export function listComments(postId: string): Promise<Result<Comment[]>> {
  return request(`/community/posts/${encodeURIComponent(postId)}/comments`);
}

export function createComment(postId: string, body: string, parentId?: string): Promise<Result<Comment>> {
  return request(`/community/posts/${encodeURIComponent(postId)}/comments`, json("POST", parentId ? { body, parentId } : { body }));
}

export function deleteComment(id: string): Promise<Result<void>> {
  return request(`/community/comments/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function voteComment(id: string, value: Vote): Promise<Result<{ score: number; vote: Vote }>> {
  return request(`/community/comments/${encodeURIComponent(id)}/vote`, json("PUT", { value }));
}

export function reportContent(input: { targetType: ContentReportTarget; targetId: string; reason: ReportReason; details?: string }): Promise<Result<{ id: string }>> {
  return request("/community/reports", json("POST", input));
}

export function setBlocked(userId: string, blocked: boolean): Promise<Result<{ blocked: boolean }>> {
  return request(`/community/blocks/${encodeURIComponent(userId)}`, json("PUT", { blocked }));
}

export function getPublicProfile(userId: string): Promise<Result<PublicProfile>> {
  return request(`/users/${encodeURIComponent(userId)}`);
}

export function moderationQueue(status: "PENDING" | "REVIEWING" | "RESOLVED" | "DISMISSED" = "PENDING"): Promise<Result<QueueItem[]>> {
  return request(`/moderation/reports?status=${status}`);
}

/** SOC-04 — a hidden post or comment, for staff. */
export type HiddenItem = {
  type: "post" | "comment";
  id: string;
  excerpt: string;
  post: { id: string; title: string | null };
  author: { id: string; displayName: string };
  hiddenAt: string;
  hiddenBy: { id: string; displayName: string } | null;
  reason: string | null;
  reportCount: number;
};

export function moderationHidden(cursor?: string): Promise<Result<{ items: HiddenItem[]; nextCursor: string | null }>> {
  return request(`/moderation/hidden?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
}

export type AuditEntry = { id: string; action: string; reason: string | null; createdAt: string; actor: { id: string; displayName: string | null } | null };

export function moderationHistory(targetType: "POST" | "COMMENT", targetId: string): Promise<Result<AuditEntry[]>> {
  return request(`/moderation/history/${targetType}/${targetId}`);
}

export function moderate(input: { targetType: ReportTarget; targetId: string; action: "HIDE" | "RESTORE" | "DISMISS" | "ESCALATE" | "SUSPEND"; reason: string }): Promise<Result<{ closedReports: number; escalatedReports?: number }>> {
  return request("/moderation/actions", json("POST", input));
}

export function listBlocked(): Promise<Result<Author[]>> {
  return request("/community/blocks");
}

// ---- SOC-02 ------------------------------------------------------------------

export type JournalItem = {
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  title: string | null;
  kind: string | null;
  section: number | null;
  task: number | null;
  part: number | null;
  score: number | null;
  maxScore: number | null;
  accuracy: number | null;
  bandEstimate: number | null;
  wordCount: number | null;
  speakingSeconds: number | null;
  timeSpentSeconds: number | null;
};

export type JournalSummary = { date: string; timeZone: string; activities: number; studySeconds: number; items: JournalItem[] };

/** Set by the server only: a shared achievement, or a journal entry's day summary. */
export type PostAttachment =
  | { kind: "achievement"; key: string; icon: string; title: string; description: string; target: number; verifiedAt: string }
  | ({ kind: "journal" } & JournalSummary);

export type Achievement = {
  key: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
  progress: { value: number; target: number };
  attemptId: string | null;
  sharedPostId: string | null;
};

export function viewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function listAchievements(): Promise<Result<Achievement[]>> {
  return request(`/community/achievements?tz=${encodeURIComponent(viewerTimeZone())}`);
}

export function shareAchievement(key: string, input: { body?: string; visibility: "PUBLIC" | "PRIVATE" }): Promise<Result<Post>> {
  return request(`/community/achievements/${encodeURIComponent(key)}/share`, json("POST", { ...input, tz: viewerTimeZone() }));
}

export function getJournalSummary(date: string): Promise<Result<JournalSummary & { draft: string }>> {
  return request(`/community/journal/summary?date=${date}&tz=${encodeURIComponent(viewerTimeZone())}`);
}

export function postJournal(input: { date: string; body: string; tags: string[]; visibility: "PUBLIC" | "PRIVATE" }): Promise<Result<Post>> {
  return request("/community/journal", json("POST", { ...input, tz: viewerTimeZone() }));
}

/** YYYY-MM-DD in the viewer's own zone, `daysAgo` days back. */
export function localDay(daysAgo = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: viewerTimeZone(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - daysAgo * 86_400_000));
}

const CONTACT_KINDS: Record<string, string> = { phone: "số điện thoại", email: "email", link: "đường link tới Zalo, Telegram, Facebook hay ứng dụng nhắn tin", handle: "tài khoản Zalo, Telegram hay ứng dụng nhắn tin" };

/** The CONTACT_INFO refusal for a post or comment, in words. */
export function communityContactText(details?: Record<string, unknown>): string {
  const kind = typeof details?.kind === "string" ? CONTACT_KINDS[details.kind] : undefined;
  return `Vui lòng không đăng ${kind ?? "thông tin liên hệ"} trong cộng đồng. Hãy trao đổi ngay tại đây để mọi người cùng được bảo vệ khỏi lừa đảo.`;
}
