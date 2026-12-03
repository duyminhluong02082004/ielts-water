import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/current-user";
import { assertNoContactInfo } from "../tutors/contact-guard";
import { COMMENT_MAX, type CreateComment, type CreatePost, type ListPostsQuery, type UpdatePost } from "./community.schema";
import { DAY_MS, decodeCursor, encodeCursor, excerpt, normaliseBody, overLimit, TEN_MINUTES_MS, topSince, WRITE_LIMITS } from "./community.rules";

export type AuthorView = { id: string; displayName: string; avatarUrl: string | null };

export type PostView = {
  id: string;
  type: string;
  title: string | null;
  body: string;
  truncated: boolean;
  visibility: "PUBLIC" | "PRIVATE";
  /** HIDDEN: shown only to its author and moderators, labelled as hidden. */
  moderationStatus: "VISIBLE" | "HIDDEN";
  author: AuthorView;
  tags: { slug: string; label: string }[];
  score: number;
  upvotes: number;
  downvotes: number;
  commentCount: number;
  attachment: unknown;
  createdAt: string;
  editedAt: string | null;
  viewer: { vote: -1 | 0 | 1; bookmarked: boolean; isAuthor: boolean; canModerate: boolean };
};

export type CommentView = {
  id: string;
  parentId: string | null;
  body: string;
  /** Removed (by its author or a moderator) but kept because it has replies. */
  removed: boolean;
  author: AuthorView | null;
  score: number;
  createdAt: string;
  editedAt: string | null;
  viewer: { vote: -1 | 0 | 1; isAuthor: boolean };
  replies: CommentView[];
};

const authorSelect = { id: true, displayName: true, avatarKey: true, avatarUpdatedAt: true, createdAt: true } as const;

type AuthorRow = { id: string; displayName: string | null; avatarKey: string | null; avatarUpdatedAt: Date | null; createdAt: Date };

/** Public: never the email. A person who has not set a name shows as a learner. */
export function toAuthor(row: AuthorRow): AuthorView {
  return {
    id: row.id,
    displayName: row.displayName?.trim() || "Học viên IELTS Water",
    avatarUrl: row.avatarKey ? `/api/v1/users/${row.id}/avatar?v=${(row.avatarUpdatedAt ?? row.createdAt).getTime()}` : null,
  };
}

const MODERATOR_ROLES = new Set(["ADMIN", "MODERATOR"]);
export const canModerate = (viewer: AuthenticatedUser | null) => Boolean(viewer && MODERATOR_ROLES.has(viewer.role));

const postInclude = {
  author: { select: authorSelect },
  tags: { select: { tag: { select: { slug: true, label: true } } } },
} as const;

type PostRow = Prisma.PostGetPayload<{ include: typeof postInclude }>;

/**
 * SOC-01 — posts, comments, votes and bookmarks. Who may see what:
 * - a PRIVATE post: its author only;
 * - a post hidden by moderation: its author (labelled) and moderators;
 * - a post its author deleted: no one;
 * - posts and comments by someone the viewer blocked: not shown to the viewer.
 */
@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  listTags() {
    return this.prisma.communityTag.findMany({ where: { active: true }, orderBy: { order: "asc" }, select: { slug: true, label: true, description: true } });
  }

  // ---- posts ----------------------------------------------------------------

  async list(viewer: AuthenticatedUser | null, query: ListPostsQuery) {
    if (query.saved && !viewer) return { items: [], nextCursor: null };
    const blocked = viewer ? await this.blockedIds(viewer.id) : [];
    const cursor = decodeCursor(query.cursor, query.sort);
    const since = query.sort === "top" ? topSince(query.period) : null;

    const where: Prisma.PostWhereInput = {
      deletedAt: null,
      AND: [
        // Public and visible to everyone; a viewer's own private or hidden posts only on their own profile.
        query.author && viewer?.id === query.author
          ? {}
          : { visibility: "PUBLIC", moderationStatus: "VISIBLE" },
        blocked.length ? { authorId: { notIn: blocked } } : {},
        query.author ? { authorId: query.author } : {},
        query.type ? { type: query.type } : {},
        query.tag ? { tags: { some: { tag: { slug: query.tag } } } } : {},
        query.q ? { OR: [{ title: { contains: query.q, mode: "insensitive" } }, { body: { contains: query.q, mode: "insensitive" } }] } : {},
        query.saved && viewer ? { bookmarks: { some: { userId: viewer.id } } } : {},
        since ? { createdAt: { gte: since } } : {},
        cursor ? this.afterCursor(query.sort, cursor) : {},
      ],
    };
    const orderBy: Prisma.PostOrderByWithRelationInput[] =
      query.sort === "top"
        ? [{ score: "desc" }, { id: "desc" }]
        : query.sort === "active"
          ? [{ lastActivityAt: "desc" }, { id: "desc" }]
          : [{ createdAt: "desc" }, { id: "desc" }];

    const rows = await this.prisma.post.findMany({ where, orderBy, take: query.limit + 1, include: postInclude });
    const page = rows.slice(0, query.limit);
    const views = await this.toViews(viewer, page, true);
    const last = page[page.length - 1];
    const nextCursor =
      rows.length > query.limit && last
        ? encodeCursor({
            value: query.sort === "top" ? last.score : (query.sort === "active" ? last.lastActivityAt : last.createdAt).toISOString(),
            id: last.id,
          })
        : null;
    return { items: views, nextCursor };
  }

  async get(viewer: AuthenticatedUser | null, id: string): Promise<PostView> {
    const row = await this.prisma.post.findUnique({ where: { id }, include: postInclude });
    if (!row || !this.canSee(viewer, row)) throw postNotFound();
    if (viewer && (await this.isBlocked(viewer.id, row.authorId))) throw postNotFound();
    return (await this.toViews(viewer, [row], false))[0];
  }

  async create(user: AuthenticatedUser, input: CreatePost): Promise<PostView> {
    return this.insert(user, { ...input, attachment: null });
  }

  /**
   * Every post goes in here, including the ones SOC-02 builds on the server
   * (a journal entry's day summary, a shared achievement): the attachment is
   * only ever set by server code, never taken from a request body.
   */
  async insert(user: AuthenticatedUser, input: Omit<CreatePost, "type"> & { type: CreatePost["type"] | "ACHIEVEMENT"; attachment: Prisma.InputJsonValue | null }): Promise<PostView> {
    const [recent, daily] = await Promise.all([
      this.prisma.post.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - TEN_MINUTES_MS) } } }),
      this.prisma.post.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - DAY_MS) } } }),
    ]);
    if (overLimit({ recent, daily }, { recent: WRITE_LIMITS.postsPer10Min, daily: WRITE_LIMITS.postsPerDay })) throw tooMany("Bạn đăng bài hơi nhanh. Hãy đợi một lúc rồi đăng tiếp.");
    if (input.type === "BLOG" && !input.title) throw new UnprocessableEntityException({ code: "TITLE_REQUIRED", message: "A blog post needs a title." });
    assertNoContactInfo({ title: input.title, body: input.body }, "community");

    const tagIds = await this.tagIds(input.tags);
    const row = await this.prisma.post.create({
      data: {
        authorId: user.id,
        type: input.type,
        title: input.title ?? null,
        body: normaliseBody(input.body),
        visibility: input.visibility,
        ...(input.attachment !== null ? { attachment: input.attachment } : {}),
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
      },
      include: postInclude,
    });
    return (await this.toViews(user, [row], false))[0];
  }

  async update(user: AuthenticatedUser, id: string, input: UpdatePost): Promise<PostView> {
    const post = await this.ownedPost(user, id);
    if (post.type === "BLOG" && input.title === null) throw new UnprocessableEntityException({ code: "TITLE_REQUIRED", message: "A blog post needs a title." });
    // An achievement's title names what was verified; only the learner's words are theirs to change.
    if (post.type === "ACHIEVEMENT" && input.title !== undefined) throw new UnprocessableEntityException({ code: "VERIFIED_TITLE", message: "An achievement's title cannot be changed." });
    assertNoContactInfo({ title: input.title, body: input.body }, "community");
    const tagIds = input.tags ? await this.tagIds(input.tags) : null;
    const row = await this.prisma.post.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.body !== undefined ? { body: normaliseBody(input.body) } : {}),
        ...(input.visibility ? { visibility: input.visibility } : {}),
        ...(tagIds ? { tags: { deleteMany: {}, create: tagIds.map((tagId) => ({ tagId })) } } : {}),
        editedAt: new Date(),
      },
      include: postInclude,
    });
    return (await this.toViews(user, [row], false))[0];
  }

  /** The author deletes their own post. A moderator hides instead (moderation.service.ts), which is reversible and audited. */
  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    await this.ownedPost(user, id);
    await this.prisma.post.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  /**
   * One vote per person per post: the vote row is keyed by (post, person), so
   * voting again changes it and a repeated request changes nothing. The
   * post's counts are recomputed from the vote rows in the same transaction,
   * never incremented from what the client says.
   */
  async votePost(user: AuthenticatedUser, id: string, value: -1 | 0 | 1) {
    const post = await this.prisma.post.findUnique({ where: { id }, select: { id: true, authorId: true, visibility: true, moderationStatus: true, deletedAt: true } });
    if (!post || !this.canSee(user, post)) throw postNotFound();
    if (post.authorId === user.id) throw new ForbiddenException({ code: "OWN_CONTENT", message: "You cannot vote on your own post." });

    return this.prisma.$transaction(async (tx) => {
      if (value === 0) await tx.postVote.deleteMany({ where: { postId: id, userId: user.id } });
      else await tx.postVote.upsert({ where: { postId_userId: { postId: id, userId: user.id } }, create: { postId: id, userId: user.id, value }, update: { value } });
      const [up, down] = await Promise.all([tx.postVote.count({ where: { postId: id, value: 1 } }), tx.postVote.count({ where: { postId: id, value: -1 } })]);
      await tx.post.update({ where: { id }, data: { upvotes: up, downvotes: down, score: up - down } });
      return { score: up - down, upvotes: up, downvotes: down, vote: value };
    });
  }

  async bookmark(user: AuthenticatedUser, id: string, saved: boolean): Promise<{ bookmarked: boolean }> {
    const post = await this.prisma.post.findUnique({ where: { id }, select: { id: true, authorId: true, visibility: true, moderationStatus: true, deletedAt: true } });
    if (!post || !this.canSee(user, post)) throw postNotFound();
    if (saved) await this.prisma.bookmark.upsert({ where: { postId_userId: { postId: id, userId: user.id } }, create: { postId: id, userId: user.id }, update: {} });
    else await this.prisma.bookmark.deleteMany({ where: { postId: id, userId: user.id } });
    return { bookmarked: saved };
  }

  // ---- comments -------------------------------------------------------------

  async listComments(viewer: AuthenticatedUser | null, postId: string): Promise<CommentView[]> {
    await this.get(viewer, postId);
    const blocked = new Set(viewer ? await this.blockedIds(viewer.id) : []);
    const moderator = canModerate(viewer);
    const rows = await this.prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: "asc" },
      take: 500,
      include: { author: { select: authorSelect } },
    });
    const votes = viewer
      ? new Map(
          (await this.prisma.commentVote.findMany({ where: { userId: viewer.id, commentId: { in: rows.map((row) => row.id) } }, select: { commentId: true, value: true } })).map(
            (vote) => [vote.commentId, vote.value],
          ),
        )
      : new Map<string, number>();

    const visible = (row: (typeof rows)[number]) =>
      !row.deletedAt && !blocked.has(row.authorId) && (row.moderationStatus === "VISIBLE" || moderator || row.authorId === viewer?.id);
    const view = (row: (typeof rows)[number], replies: CommentView[]): CommentView => {
      const shown = visible(row);
      return {
        id: row.id,
        parentId: row.parentId,
        body: shown ? row.body : "",
        removed: !shown,
        author: shown ? toAuthor(row.author) : null,
        score: shown ? row.score : 0,
        createdAt: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        viewer: { vote: (votes.get(row.id) ?? 0) as -1 | 0 | 1, isAuthor: row.authorId === viewer?.id },
        replies,
      };
    };

    const repliesOf = new Map<string, CommentView[]>();
    for (const row of rows) {
      if (row.parentId && visible(row)) repliesOf.set(row.parentId, [...(repliesOf.get(row.parentId) ?? []), view(row, [])]);
    }
    // A removed top-level comment stays as a placeholder only while it has replies.
    return rows
      .filter((row) => !row.parentId && (visible(row) || (repliesOf.get(row.id)?.length ?? 0) > 0))
      .map((row) => view(row, repliesOf.get(row.id) ?? []));
  }

  async createComment(user: AuthenticatedUser, postId: string, input: CreateComment): Promise<CommentView> {
    const post = await this.prisma.post.findUnique({ where: { id: postId }, select: { id: true, authorId: true, title: true, body: true, visibility: true, moderationStatus: true, deletedAt: true } });
    if (!post || !this.canSee(user, post)) throw postNotFound();
    // Someone the post's author blocked cannot reply to them.
    if (post.authorId !== user.id && (await this.isBlocked(post.authorId, user.id))) throw new ForbiddenException({ code: "BLOCKED", message: "You cannot comment on this post." });

    assertNoContactInfo({ body: input.body }, "community");
    const recent = await this.prisma.comment.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - TEN_MINUTES_MS) } } });
    if (overLimit({ recent }, { recent: WRITE_LIMITS.commentsPer10Min })) throw tooMany("Bạn bình luận hơi nhanh. Hãy đợi một lúc.");

    let parent: { id: string; authorId: string } | null = null;
    if (input.parentId) {
      const found = await this.prisma.comment.findUnique({ where: { id: input.parentId }, select: { id: true, postId: true, parentId: true, authorId: true, deletedAt: true } });
      if (!found || found.postId !== postId || found.deletedAt) throw new NotFoundException({ code: "COMMENT_NOT_FOUND", message: "The comment being replied to does not exist." });
      // Replies are one level deep: replying to a reply answers its top-level comment.
      parent = found.parentId ? { id: found.parentId, authorId: found.authorId } : { id: found.id, authorId: found.authorId };
    }

    const body = normaliseBody(input.body).slice(0, COMMENT_MAX);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({ data: { postId, authorId: user.id, parentId: parent?.id ?? null, body }, include: { author: { select: authorSelect } } });
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: await tx.comment.count({ where: { postId, deletedAt: null, moderationStatus: "VISIBLE" } }), lastActivityAt: new Date() },
      });
      return created;
    });

    const actorName = toAuthor(row.author).displayName;
    const postTitle = post.title ?? excerpt(post.body, 80).text;
    if (post.authorId !== user.id) {
      await this.notifications.notify({
        userId: post.authorId,
        category: "PRODUCT",
        kind: "community.comment",
        payload: { postId, postTitle, actorName, count: 1 },
        groupKey: `community.comment:${postId}`,
        merge: (previous) => ({ ...previous, actorName, count: (typeof previous.count === "number" ? previous.count : 1) + 1 }),
      });
    }
    if (parent && parent.authorId !== user.id && parent.authorId !== post.authorId) {
      await this.notifications.notify({
        userId: parent.authorId,
        category: "PRODUCT",
        kind: "community.reply",
        payload: { postId, actorName, excerpt: excerpt(body, 120).text },
      });
    }
    return { id: row.id, parentId: row.parentId, body: row.body, removed: false, author: toAuthor(row.author), score: 0, createdAt: row.createdAt.toISOString(), editedAt: null, viewer: { vote: 0, isAuthor: true }, replies: [] };
  }

  async updateComment(user: AuthenticatedUser, id: string, body: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id }, select: { authorId: true, deletedAt: true } });
    if (!comment || comment.deletedAt || comment.authorId !== user.id) throw commentNotFound();
    assertNoContactInfo({ body }, "community");
    await this.prisma.comment.update({ where: { id }, data: { body: normaliseBody(body), editedAt: new Date() } });
    return { id, body: normaliseBody(body) };
  }

  async removeComment(user: AuthenticatedUser, id: string): Promise<void> {
    const comment = await this.prisma.comment.findUnique({ where: { id }, select: { authorId: true, postId: true, deletedAt: true } });
    if (!comment || comment.deletedAt || comment.authorId !== user.id) throw commentNotFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.comment.update({ where: { id }, data: { deletedAt: new Date() } });
      await tx.post.update({ where: { id: comment.postId }, data: { commentCount: await tx.comment.count({ where: { postId: comment.postId, deletedAt: null, moderationStatus: "VISIBLE" } }) } });
    });
  }

  async voteComment(user: AuthenticatedUser, id: string, value: -1 | 0 | 1) {
    const comment = await this.prisma.comment.findUnique({ where: { id }, select: { authorId: true, postId: true, deletedAt: true, moderationStatus: true } });
    if (!comment || comment.deletedAt || comment.moderationStatus !== "VISIBLE") throw commentNotFound();
    if (comment.authorId === user.id) throw new ForbiddenException({ code: "OWN_CONTENT", message: "You cannot vote on your own comment." });
    await this.get(user, comment.postId);
    return this.prisma.$transaction(async (tx) => {
      if (value === 0) await tx.commentVote.deleteMany({ where: { commentId: id, userId: user.id } });
      else await tx.commentVote.upsert({ where: { commentId_userId: { commentId: id, userId: user.id } }, create: { commentId: id, userId: user.id, value }, update: { value } });
      const [up, down] = await Promise.all([tx.commentVote.count({ where: { commentId: id, value: 1 } }), tx.commentVote.count({ where: { commentId: id, value: -1 } })]);
      await tx.comment.update({ where: { id }, data: { upvotes: up, downvotes: down, score: up - down } });
      return { score: up - down, vote: value };
    });
  }

  // ---- blocks ---------------------------------------------------------------

  async block(user: AuthenticatedUser, targetId: string, blocked: boolean) {
    if (targetId === user.id) throw new UnprocessableEntityException({ code: "SELF_BLOCK", message: "You cannot block yourself." });
    const exists = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!exists) throw new NotFoundException({ code: "USER_NOT_FOUND", message: "No such user." });
    if (blocked) await this.prisma.userBlock.upsert({ where: { blockerId_blockedId: { blockerId: user.id, blockedId: targetId } }, create: { blockerId: user.id, blockedId: targetId }, update: {} });
    else await this.prisma.userBlock.deleteMany({ where: { blockerId: user.id, blockedId: targetId } });
    return { blocked };
  }

  async listBlocked(user: AuthenticatedUser): Promise<AuthorView[]> {
    const rows = await this.prisma.userBlock.findMany({ where: { blockerId: user.id }, orderBy: { createdAt: "desc" }, select: { blocked: { select: authorSelect } } });
    return rows.map((row) => toAuthor(row.blocked));
  }

  // ---- helpers ----------------------------------------------------------------

  private canSee(viewer: AuthenticatedUser | null, post: { authorId: string; visibility: string; moderationStatus: string; deletedAt: Date | null }): boolean {
    if (post.deletedAt) return false;
    const own = viewer?.id === post.authorId;
    if (post.visibility === "PRIVATE" && !own) return false;
    if (post.moderationStatus !== "VISIBLE" && !own && !canModerate(viewer)) return false;
    return true;
  }

  private async ownedPost(user: AuthenticatedUser, id: string) {
    const post = await this.prisma.post.findUnique({ where: { id }, select: { id: true, authorId: true, type: true, deletedAt: true } });
    if (!post || post.deletedAt || post.authorId !== user.id) throw postNotFound();
    return post;
  }

  private async tagIds(slugs: string[]): Promise<string[]> {
    if (!slugs.length) return [];
    const unique = [...new Set(slugs)];
    const tags = await this.prisma.communityTag.findMany({ where: { slug: { in: unique }, active: true }, select: { id: true } });
    if (tags.length !== unique.length) throw new UnprocessableEntityException({ code: "UNKNOWN_TAG", message: "One of the tags does not exist." });
    return tags.map((tag) => tag.id);
  }

  async blockedIds(userId: string): Promise<string[]> {
    return (await this.prisma.userBlock.findMany({ where: { blockerId: userId }, select: { blockedId: true } })).map((row) => row.blockedId);
  }

  private async isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
    return (await this.prisma.userBlock.count({ where: { blockerId, blockedId } })) > 0;
  }

  private afterCursor(sort: "new" | "top" | "active", cursor: { value: string | number; id: string }): Prisma.PostWhereInput {
    if (sort === "top") {
      const score = cursor.value as number;
      return { OR: [{ score: { lt: score } }, { score, id: { lt: cursor.id } }] };
    }
    const field = sort === "active" ? "lastActivityAt" : "createdAt";
    const at = new Date(cursor.value as string);
    return { OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: cursor.id } }] };
  }

  private async toViews(viewer: AuthenticatedUser | null, rows: PostRow[], shorten: boolean): Promise<PostView[]> {
    const ids = rows.map((row) => row.id);
    const [votes, saved] = viewer && ids.length
      ? await Promise.all([
          this.prisma.postVote.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true, value: true } }),
          this.prisma.bookmark.findMany({ where: { userId: viewer.id, postId: { in: ids } }, select: { postId: true } }),
        ])
      : [[], []];
    const voteOf = new Map(votes.map((vote) => [vote.postId, vote.value]));
    const savedSet = new Set(saved.map((entry) => entry.postId));
    return rows.map((row) => {
      const body = shorten ? excerpt(row.body) : { text: row.body, truncated: false };
      return {
        id: row.id,
        type: row.type,
        title: row.title,
        body: body.text,
        truncated: body.truncated,
        visibility: row.visibility,
        moderationStatus: row.moderationStatus,
        author: toAuthor(row.author),
        tags: row.tags.map((entry) => entry.tag),
        score: row.score,
        upvotes: row.upvotes,
        downvotes: row.downvotes,
        commentCount: row.commentCount,
        attachment: row.attachment,
        createdAt: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        viewer: {
          vote: (voteOf.get(row.id) ?? 0) as -1 | 0 | 1,
          bookmarked: savedSet.has(row.id),
          isAuthor: viewer?.id === row.authorId,
          canModerate: canModerate(viewer),
        },
      };
    });
  }
}

function postNotFound() {
  return new NotFoundException({ code: "POST_NOT_FOUND", message: "Post not found." });
}

function commentNotFound() {
  return new NotFoundException({ code: "COMMENT_NOT_FOUND", message: "Comment not found." });
}

function tooMany(message: string) {
  return new HttpException({ code: "WRITE_LIMIT", message }, HttpStatus.TOO_MANY_REQUESTS);
}
