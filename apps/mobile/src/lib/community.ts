import { API_BASE_URL, api, timeZone, type ApiResult } from "./api";

/**
 * SOC-03 — the community on the app: the same /api/v1/community routes the
 * website uses (SOC-01, SOC-02). Scores, counts and the verified blocks always
 * come from the server.
 */

export type PostType = "STATUS" | "BLOG" | "JOURNAL" | "QUESTION" | "RESOURCE" | "EXPERIENCE" | "ACHIEVEMENT";
export type WritablePostType = Exclude<PostType, "ACHIEVEMENT">;
export type Vote = -1 | 0 | 1;
export type FeedSort = "new" | "top" | "active";
export type ReportReason = "SPAM" | "HARASSMENT" | "MISINFORMATION" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER" | "SCAM" | "IMPERSONATION";
/** A post or comment; a person is reported with evidence through lib/userReport.ts. */
export type ReportTarget = "POST" | "COMMENT";

export type Author = { id: string; displayName: string; avatarUrl: string | null };
export type Tag = { slug: string; label: string; description?: string | null };

export type JournalItem = {
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  title: string | null;
  section: number | null;
  task: number | null;
  part: number | null;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
  wordCount: number | null;
  speakingSeconds: number | null;
};
export type JournalSummary = { date: string; activities: number; studySeconds: number; items: JournalItem[] };

export type PostAttachment =
  | { kind: "achievement"; key: string; icon: string; title: string; description: string }
  | ({ kind: "journal" } & JournalSummary);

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
  commentCount: number;
  attachment: PostAttachment | null;
  createdAt: string;
  editedAt: string | null;
  viewer: { vote: Vote; bookmarked: boolean; isAuthor: boolean };
};

export type Comment = {
  id: string;
  parentId: string | null;
  body: string;
  removed: boolean;
  author: Author | null;
  score: number;
  createdAt: string;
  viewer: { vote: Vote; isAuthor: boolean };
  replies: Comment[];
};

export type Achievement = {
  key: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
  progress: { value: number; target: number };
  sharedPostId: string | null;
};

export type PublicProfile = Author & { joinedAt: string; posts: number };

export const POST_TYPE_LABELS: Record<PostType, string> = {
  STATUS: "Cập nhật",
  BLOG: "Bài viết",
  JOURNAL: "Nhật ký học",
  QUESTION: "Câu hỏi",
  RESOURCE: "Tài liệu",
  EXPERIENCE: "Kinh nghiệm thi",
  ACHIEVEMENT: "Thành tích",
};

export const WRITABLE_TYPES: WritablePostType[] = ["STATUS", "QUESTION", "BLOG", "JOURNAL", "RESOURCE", "EXPERIENCE"];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  SPAM: "Spam hoặc quảng cáo",
  HARASSMENT: "Quấy rối",
  MISINFORMATION: "Thông tin sai lệch",
  INAPPROPRIATE: "Nội dung không phù hợp",
  COPYRIGHT: "Vi phạm bản quyền",
  OTHER: "Lý do khác",
  SCAM: "Lừa đảo / giao dịch ngoài nền tảng",
  IMPERSONATION: "Giả mạo",
};

/** Reasons for reporting a person (ADM-01). */
export const USER_REPORT_REASONS: ReportReason[] = ["HARASSMENT", "SCAM", "INAPPROPRIATE", "IMPERSONATION", "OTHER"];
/** Reasons for reporting a post or comment. */
export const CONTENT_REPORT_REASONS: ReportReason[] = ["SPAM", "HARASSMENT", "MISINFORMATION", "INAPPROPRIATE", "COPYRIGHT", "OTHER"];

export const SORT_LABELS: Record<FeedSort, string> = { new: "Mới nhất", top: "Nổi bật", active: "Sôi nổi" };

/** Authors' pictures are public (GET /users/:id/avatar), so a plain image URL works. */
export function avatarUri(author: Author | null): string | null {
  return author?.avatarUrl ? `${API_BASE_URL}${author.avatarUrl}` : null;
}

const id = (value: string) => encodeURIComponent(value);

export function listTags(): Promise<ApiResult<Tag[]>> {
  return api("/community/tags");
}

export type FeedQuery = { sort?: FeedSort; tag?: string; author?: string; saved?: boolean; cursor?: string };

export function listPosts(query: FeedQuery): Promise<ApiResult<{ items: Post[]; nextCursor: string | null }>> {
  const params = new URLSearchParams();
  if (query.sort && query.sort !== "new") params.set("sort", query.sort);
  if (query.sort === "top") params.set("period", "month");
  if (query.tag) params.set("tag", query.tag);
  if (query.author) params.set("author", query.author);
  if (query.saved) params.set("saved", "true");
  if (query.cursor) params.set("cursor", query.cursor);
  return api(`/community/posts?${params.toString()}`);
}

export function getPost(postId: string): Promise<ApiResult<Post>> {
  return api(`/community/posts/${id(postId)}`);
}

export function createPost(input: { type: WritablePostType; title?: string; body: string; tags: string[]; visibility: "PUBLIC" | "PRIVATE" }): Promise<ApiResult<Post>> {
  return api("/community/posts", { body: input });
}

export function deletePost(postId: string): Promise<ApiResult<void>> {
  return api(`/community/posts/${id(postId)}`, { method: "DELETE" });
}

export function votePost(postId: string, value: Vote): Promise<ApiResult<{ score: number; vote: Vote }>> {
  return api(`/community/posts/${id(postId)}/vote`, { method: "PUT", body: { value } });
}

export function bookmarkPost(postId: string, saved: boolean): Promise<ApiResult<{ bookmarked: boolean }>> {
  return api(`/community/posts/${id(postId)}/bookmark`, { method: "PUT", body: { saved } });
}

export function listComments(postId: string): Promise<ApiResult<Comment[]>> {
  return api(`/community/posts/${id(postId)}/comments`);
}

export function createComment(postId: string, body: string, parentId?: string): Promise<ApiResult<Comment>> {
  return api(`/community/posts/${id(postId)}/comments`, { body: parentId ? { body, parentId } : { body } });
}

export function deleteComment(commentId: string): Promise<ApiResult<void>> {
  return api(`/community/comments/${id(commentId)}`, { method: "DELETE" });
}

export function voteComment(commentId: string, value: Vote): Promise<ApiResult<{ score: number; vote: Vote }>> {
  return api(`/community/comments/${id(commentId)}/vote`, { method: "PUT", body: { value } });
}

export function reportContent(input: { targetType: ReportTarget; targetId: string; reason: ReportReason }): Promise<ApiResult<{ id: string }>> {
  return api("/community/reports", { body: input });
}

export function setBlocked(userId: string, blocked: boolean): Promise<ApiResult<{ blocked: boolean }>> {
  return api(`/community/blocks/${id(userId)}`, { method: "PUT", body: { blocked } });
}

export function listBlocked(): Promise<ApiResult<Author[]>> {
  return api("/community/blocks");
}

export function getPublicProfile(userId: string): Promise<ApiResult<PublicProfile>> {
  return api(`/users/${id(userId)}`);
}

export function listAchievements(): Promise<ApiResult<Achievement[]>> {
  return api(`/community/achievements?tz=${encodeURIComponent(timeZone())}`);
}

export function shareAchievement(key: string, body?: string): Promise<ApiResult<Post>> {
  return api(`/community/achievements/${id(key)}/share`, { body: { ...(body ? { body } : {}), tz: timeZone() } });
}

export function getJournalSummary(date: string): Promise<ApiResult<JournalSummary & { draft: string }>> {
  return api(`/community/journal/summary?date=${date}&tz=${encodeURIComponent(timeZone())}`);
}

export function postJournal(input: { date: string; body: string; tags: string[]; visibility: "PUBLIC" | "PRIVATE" }): Promise<ApiResult<Post>> {
  return api("/community/journal", { body: { ...input, tz: timeZone() } });
}

/** YYYY-MM-DD in the learner's zone, `daysAgo` days back. */
export function localDay(daysAgo = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - daysAgo * 86_400_000));
}

const SKILL_NAMES = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" } as const;

export function formatMinutes(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} giờ ${minutes % 60} phút` : `${hours} giờ`;
}

export function journalItemLabel(item: JournalItem): string {
  const where = item.task ? `Task ${item.task}` : item.part ? `Part ${item.part}` : item.section ? `Section ${item.section}` : null;
  return [SKILL_NAMES[item.skill], item.title ?? where].filter(Boolean).join(" · ");
}

export function journalItemFacts(item: JournalItem): string {
  const facts: string[] = [];
  if (item.score !== null && item.maxScore) facts.push(`${item.score}/${item.maxScore}`);
  if (item.bandEstimate !== null) facts.push(`Band ${item.bandEstimate}`);
  if (item.wordCount) facts.push(`${item.wordCount} từ`);
  if (item.speakingSeconds) facts.push(`nói ${formatMinutes(item.speakingSeconds)}`);
  return facts.join(" · ");
}

// After posting from the composer (a modal), the feed under it reloads when it is focused again.
let feedStale = false;
export function markFeedStale(): void {
  feedStale = true;
}
export function takeFeedStale(): boolean {
  const stale = feedStale;
  feedStale = false;
  return stale;
}

const CONTACT_KINDS: Record<string, string> = { phone: "số điện thoại", email: "email", link: "đường link tới Zalo, Telegram, Facebook hay ứng dụng nhắn tin", handle: "tài khoản Zalo, Telegram hay ứng dụng nhắn tin" };

/** The CONTACT_INFO refusal for a post or comment, in words. */
export function communityContactText(details?: Record<string, unknown>): string {
  const kind = typeof details?.kind === "string" ? CONTACT_KINDS[details.kind] : undefined;
  return `Vui lòng không đăng ${kind ?? "thông tin liên hệ"} trong cộng đồng. Hãy trao đổi ngay tại đây để mọi người cùng được bảo vệ khỏi lừa đảo.`;
}
