import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { renderNotification } from "../src/notifications/notification-kinds";
import { decodeCursor, encodeCursor, excerpt, normaliseBody, overLimit, topSince } from "../src/community/community.rules";
import { CreatePostSchema, ModerationActionSchema } from "../src/community/community.schema";

describe("community rules (SOC-01)", () => {
  it("round-trips a cursor and refuses a forged one", () => {
    const id = "6f1c1a52-6b5e-4c55-9d38-0c3c8d5c1a11";
    expect(decodeCursor(encodeCursor({ value: 12, id }), "top")).toEqual({ value: 12, id });
    expect(decodeCursor(encodeCursor({ value: "2026-10-25T00:00:00.000Z", id }), "new")).toEqual({ value: "2026-10-25T00:00:00.000Z", id });
    expect(decodeCursor(encodeCursor({ value: "2026-10-25T00:00:00.000Z", id }), "top")).toBeNull();
    expect(decodeCursor(encodeCursor({ value: "not a date", id }), "new")).toBeNull();
    expect(decodeCursor(encodeCursor({ value: 1, id: "x' OR 1=1" }), "top")).toBeNull();
    expect(decodeCursor("%%%", "new")).toBeNull();
  });

  it("limits writes and windows the top sort", () => {
    expect(overLimit({ recent: 4, daily: 10 }, { recent: 5, daily: 30 })).toBe(false);
    expect(overLimit({ recent: 5 }, { recent: 5 })).toBe(true);
    expect(overLimit({ recent: 0, daily: 30 }, { recent: 5, daily: 30 })).toBe(true);
    expect(topSince("all")).toBeNull();
    expect(topSince("week", 8 * 86_400_000)?.getTime()).toBe(86_400_000);
  });

  it("shortens a long post at a word and tidies pasted blank lines", () => {
    const long = "word ".repeat(300);
    const cut = excerpt(long, 100);
    expect(cut.truncated).toBe(true);
    expect(cut.text.endsWith("word…")).toBe(true);
    expect(excerpt("short").truncated).toBe(false);
    expect(normaliseBody("a\r\n\r\n\r\n\r\nb  ")).toBe("a\n\nb");
  });

  it("refuses fields a client must not set, and achievements written by hand", () => {
    expect(CreatePostSchema.safeParse({ type: "STATUS", body: "hi", score: 100 }).success).toBe(false);
    expect(CreatePostSchema.safeParse({ type: "STATUS", body: "hi", authorId: "x" }).success).toBe(false);
    expect(CreatePostSchema.safeParse({ type: "ACHIEVEMENT", body: "Band 9!" }).success).toBe(false);
    expect(ModerationActionSchema.safeParse({ targetType: "POST", targetId: "6f1c1a52-6b5e-4c55-9d38-0c3c8d5c1a11", action: "HIDE" }).success).toBe(false);
  });

  it("words the community notifications", () => {
    expect(renderNotification("community.comment", { postId: "p1", postTitle: "My plan", actorName: "Lan", count: 1 })).toMatchObject({
      icon: "community",
      title: "Lan đã bình luận bài của bạn",
      href: "/community/posts/p1",
    });
    expect(renderNotification("community.comment", { postId: "p1", postTitle: "My plan", actorName: "Lan", count: 3 }).title).toBe("3 bình luận mới trong bài của bạn");
    expect(renderNotification("community.reply", { postId: "p1", actorName: "Minh", excerpt: "Agree" }).title).toBe("Minh đã trả lời bình luận của bạn");
  });
});

/**
 * Against a real database: one vote per person, who can see and change
 * what, blocks, reports and the moderation queue. Runs only when
 * TEST_DATABASE_URL points at a migrated database:
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/community.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("community (SOC-01, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { author: `soc-a-${stamp}@example.test`, reader: `soc-b-${stamp}@example.test`, moderator: `soc-m-${stamp}@example.test`, admin: `soc-ad-${stamp}@example.test` };
  const cookies: Record<keyof typeof emails, string> = { author: "", reader: "", moderator: "", admin: "" };
  const ids: Record<keyof typeof emails, string> = { author: "", reader: "", moderator: "", admin: "" };
  let postId = "";
  let commentId = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `soc-test-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.moderator }, data: { role: "MODERATOR" } });
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      await prisma.auditLog.deleteMany({ where: { actorId: ids.moderator } });
      await prisma.notification.deleteMany({ where: { userId: { in: Object.values(ids) } } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  const as = (who: keyof typeof emails) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    put: (path: string) => http().put(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    patch: (path: string) => http().patch(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    delete: (path: string) => http().delete(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });

  it("needs an account to post, and a known tag", async () => {
    await http().post("/api/v1/community/posts").set("Origin", "http://localhost:3000").send({ type: "STATUS", body: "hello" }).expect(401);
    await as("author").post("/api/v1/community/posts").send({ type: "STATUS", body: "hi", tags: ["no-such-tag"] }).expect(422);
    const created = await as("author")
      .post("/api/v1/community/posts")
      .send({ type: "QUESTION", title: "How to plan Task 2?", body: `Asking for a plan ${stamp}`, tags: ["writing"] })
      .expect(201);
    postId = created.body.id;
    expect(created.body).toMatchObject({ type: "QUESTION", score: 0, tags: [{ slug: "writing", label: "Writing" }], viewer: { isAuthor: true } });
    expect(created.body.author).not.toHaveProperty("email");
  });

  it("shows a public post to anyone, a private one only to its author", async () => {
    await http().get(`/api/v1/community/posts/${postId}`).expect(200);
    const feed = await http().get(`/api/v1/community/posts?q=${stamp}`).expect(200);
    expect(feed.body.items.map((item: { id: string }) => item.id)).toContain(postId);

    const secret = await as("author").post("/api/v1/community/posts").send({ type: "JOURNAL", body: `private ${stamp}`, visibility: "PRIVATE" }).expect(201);
    await as("reader").get(`/api/v1/community/posts/${secret.body.id}`).expect(404);
    await as("author").get(`/api/v1/community/posts/${secret.body.id}`).expect(200);
    const others = await as("reader").get(`/api/v1/community/posts?q=${stamp}`).expect(200);
    expect(others.body.items.map((item: { id: string }) => item.id)).not.toContain(secret.body.id);
  });

  it("counts one vote per person, recomputed by the server", async () => {
    await as("reader").put(`/api/v1/community/posts/${postId}/vote`).send({ value: 1 }).expect(200);
    const again = await as("reader").put(`/api/v1/community/posts/${postId}/vote`).send({ value: 1 }).expect(200);
    expect(again.body).toMatchObject({ score: 1, upvotes: 1 });
    const flipped = await as("reader").put(`/api/v1/community/posts/${postId}/vote`).send({ value: -1 }).expect(200);
    expect(flipped.body).toMatchObject({ score: -1, upvotes: 0, downvotes: 1 });
    await as("moderator").put(`/api/v1/community/posts/${postId}/vote`).send({ value: 1 }).expect(200);
    expect((await http().get(`/api/v1/community/posts/${postId}`).expect(200)).body.score).toBe(0);
    await as("reader").put(`/api/v1/community/posts/${postId}/vote`).send({ value: 5 }).expect(400);
    await as("author").put(`/api/v1/community/posts/${postId}/vote`).send({ value: 1 }).expect(403);
  });

  it("lets only the author change or delete a post", async () => {
    await as("reader").patch(`/api/v1/community/posts/${postId}`).send({ body: "hijacked" }).expect(404);
    await as("reader").delete(`/api/v1/community/posts/${postId}`).expect(404);
    const edited = await as("author").patch(`/api/v1/community/posts/${postId}`).send({ body: `Asking for a plan, edited ${stamp}` }).expect(200);
    expect(edited.body.editedAt).not.toBeNull();
  });

  it("threads comments and notifies the post's author", async () => {
    const comment = await as("reader").post(`/api/v1/community/posts/${postId}/comments`).send({ body: "Start with an outline." }).expect(201);
    commentId = comment.body.id;
    await as("author").post(`/api/v1/community/posts/${postId}/comments`).send({ body: "Thanks!", parentId: commentId }).expect(201);
    const thread = await http().get(`/api/v1/community/posts/${postId}/comments`).expect(200);
    expect(thread.body).toHaveLength(1);
    expect(thread.body[0].replies).toHaveLength(1);
    expect((await http().get(`/api/v1/community/posts/${postId}`).expect(200)).body.commentCount).toBe(2);

    const bell = await as("author").get("/api/v1/notifications").expect(200);
    expect(bell.body.items.some((item: { href: string }) => item.href === `/community/posts/${postId}`)).toBe(true);
    const readerBell = await as("reader").get("/api/v1/notifications").expect(200);
    expect(readerBell.body.items.some((item: { title: string }) => item.title.includes("trả lời"))).toBe(true);
  });

  it("refuses contact details in posts and comments, on create and on edit (422 CONTACT_INFO)", async () => {
    const refused = await as("author").post("/api/v1/community/posts").send({ type: "STATUS", body: "liên hệ zalo 0912 345 678" }).expect(422);
    expect(refused.body.error).toMatchObject({ code: "CONTACT_INFO", details: { field: "body" } });
    await as("author").post("/api/v1/community/posts").send({ type: "QUESTION", title: "Email me a@b.com", body: "fine" }).expect(422);
    await as("author").patch(`/api/v1/community/posts/${postId}`).send({ body: "gọi 0912345678 nhé" }).expect(422);
    const retitled = await as("author").patch(`/api/v1/community/posts/${postId}`).send({ title: "Liên hệ zalo 0912 345 678" }).expect(422);
    expect(retitled.body.error).toMatchObject({ code: "CONTACT_INFO", details: { field: "title" } });
    await as("reader").post(`/api/v1/community/posts/${postId}/comments`).send({ body: "nhắn mình qua zalo 0912 345 678 nhé" }).expect(422);
    await as("reader").post(`/api/v1/community/posts/${postId}/comments`).send({ body: "Mình học qua Telegram group, xem https://www.ielts.org nhé" }).expect(201);
    await as("reader").patch(`/api/v1/community/comments/${commentId}`).send({ body: "fb.com/abc" }).expect(422);
  });

  it("saves a post to the viewer's own list", async () => {
    await as("reader").put(`/api/v1/community/posts/${postId}/bookmark`).send({ saved: true }).expect(200);
    const saved = await as("reader").get("/api/v1/community/posts?saved=true").expect(200);
    expect(saved.body.items.map((item: { id: string }) => item.id)).toContain(postId);
    const authorSaved = await as("author").get("/api/v1/community/posts?saved=true").expect(200);
    expect(authorSaved.body.items.map((item: { id: string }) => item.id)).not.toContain(postId);
  });

  it("hides a blocked person's posts and stops their comments", async () => {
    await as("author").put(`/api/v1/community/blocks/${ids.reader}`).send({ blocked: true }).expect(200);
    await as("reader").post(`/api/v1/community/posts/${postId}/comments`).send({ body: "still here" }).expect(403);
    await as("author").put(`/api/v1/community/blocks/${ids.reader}`).send({ blocked: false }).expect(200);
    await as("author").put(`/api/v1/community/blocks/${ids.author}`).send({ blocked: true }).expect(422);
  });

  it("takes a report once, and keeps the queue to moderators", async () => {
    await as("reader").post("/api/v1/community/reports").send({ targetType: "POST", targetId: postId, reason: "SPAM" }).expect(201);
    await as("reader").post("/api/v1/community/reports").send({ targetType: "POST", targetId: postId, reason: "SPAM" }).expect(409);
    await as("author").post("/api/v1/community/reports").send({ targetType: "POST", targetId: postId, reason: "SPAM" }).expect(422);
    await as("reader").get("/api/v1/moderation/reports").expect(403);

    const queue = await as("moderator").get("/api/v1/moderation/reports").expect(200);
    const item = queue.body.find((entry: { targetId: string }) => entry.targetId === postId);
    expect(item).toMatchObject({ targetType: "POST", reports: [{ reason: "SPAM" }] });
    expect(JSON.stringify(item)).not.toContain(ids.reader);
  });

  it("hides with a reason, audits it, and the post leaves the feed", async () => {
    await as("moderator").post("/api/v1/moderation/actions").send({ targetType: "POST", targetId: postId, action: "HIDE", reason: "Spam link" }).expect(201);
    await as("reader").get(`/api/v1/community/posts/${postId}`).expect(404);
    expect((await as("author").get(`/api/v1/community/posts/${postId}`).expect(200)).body.moderationStatus).toBe("HIDDEN");
    const feed = await http().get(`/api/v1/community/posts?q=${stamp}`).expect(200);
    expect(feed.body.items.map((item: { id: string }) => item.id)).not.toContain(postId);

    const history = await as("moderator").get(`/api/v1/moderation/history/POST/${postId}`).expect(200);
    expect(history.body[0]).toMatchObject({ action: "community.hide", reason: "Spam link" });
    expect(history.body[0].actor).not.toHaveProperty("email");

    await as("moderator").post("/api/v1/moderation/actions").send({ targetType: "POST", targetId: postId, action: "RESTORE", reason: "Reviewed again" }).expect(201);
    await as("reader").get(`/api/v1/community/posts/${postId}`).expect(200);
    await as("moderator").post("/api/v1/moderation/actions").send({ targetType: "USER", targetId: ids.reader, action: "HIDE", reason: "nope" }).expect(422);
  });

  describe("hidden content list (SOC-04)", () => {
    const act = (body: Record<string, unknown>) => as("moderator").post("/api/v1/moderation/actions").send(body);
    type Row = { id: string; type: string; reason: string | null; hiddenAt: string; reportCount: number; post: { id: string }; hiddenBy: { id: string } | null; author: { id: string } };
    const newPost = async (text: string) => (await prisma.post.create({ data: { authorId: ids.author, type: "STATUS", body: `${text} ${stamp}` }, select: { id: true } })).id;
    /** Every page of the list, following the cursors. */
    const everything = async (who: "moderator" | "admin", query = "", limit = 50) => {
      const rows: Row[] = [];
      let cursor: string | null = null;
      for (let guard = 0; guard < 200; guard++) {
        const response: { body: { items: Row[]; nextCursor: string | null } } = await as(who).get(`/api/v1/moderation/hidden?limit=${limit}${query}${cursor ? `&cursor=${cursor}` : ""}`).expect(200);
        rows.push(...response.body.items);
        cursor = response.body.nextCursor;
        if (!cursor) break;
      }
      return rows;
    };

    it("lists hidden posts and comments, keeps out author-deleted ones, and hides who reported", async () => {
      const post = await newPost("Hidden list post");
      const doomed = await newPost("Hidden then deleted");
      const orphaned = await newPost("Parent deleted");
      const note = (await as("reader").post(`/api/v1/community/posts/${post}/comments`).send({ body: `Hidden list comment ${stamp}` }).expect(201)).body.id as string;
      const orphanNote = (await as("reader").post(`/api/v1/community/posts/${orphaned}/comments`).send({ body: `Orphan comment ${stamp}` }).expect(201)).body.id as string;
      await as("author").post("/api/v1/community/reports").send({ targetType: "COMMENT", targetId: note, reason: "SPAM" }).expect(201);
      await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "Hidden for list" }).expect(201);
      await act({ targetType: "COMMENT", targetId: note, action: "HIDE", reason: "Rude comment" }).expect(201);
      await act({ targetType: "COMMENT", targetId: orphanNote, action: "HIDE", reason: "Orphan" }).expect(201);
      await act({ targetType: "POST", targetId: doomed, action: "HIDE", reason: "Hidden then author deletes" }).expect(201);
      await as("author").delete(`/api/v1/community/posts/${doomed}`).expect(204);
      await as("author").delete(`/api/v1/community/posts/${orphaned}`).expect(204);

      await as("reader").get("/api/v1/moderation/hidden").expect(403);
      await http().get("/api/v1/moderation/hidden").expect(401);

      const rows = await everything("moderator");
      const find = (id: string) => rows.find((entry) => entry.id === id);
      expect(find(post)).toMatchObject({ type: "post", reason: "Hidden for list", author: { id: ids.author }, post: { id: post }, reportCount: 0 });
      expect(find(note)).toMatchObject({ type: "comment", reason: "Rude comment", post: { id: post }, reportCount: 1 });
      expect(find(note)?.hiddenBy?.id).toBe(ids.moderator);
      expect(find(doomed)).toBeUndefined();
      expect(find(orphanNote)).toBeUndefined();
      expect(JSON.stringify(rows)).not.toMatch(/reporter/i);
      expect(rows.findIndex((entry) => entry.id === note)).toBeLessThan(rows.findIndex((entry) => entry.id === post));

      await act({ targetType: "COMMENT", targetId: note, action: "RESTORE", reason: "Reviewed again" }).expect(201);
      await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "Reviewed again" }).expect(201);
      const after = (await everything("moderator")).map((entry) => entry.id);
      expect(after).not.toContain(post);
      expect(after).not.toContain(note);
      await as("reader").get(`/api/v1/community/posts/${post}`).expect(200);
      const feed = await http().get(`/api/v1/community/posts?q=${stamp}`).expect(200);
      expect(feed.body.items.map((item: { id: string }) => item.id)).toContain(post);
      expect((await http().get(`/api/v1/community/posts/${post}`).expect(200)).body.commentCount).toBe(1);
      await as("author").delete(`/api/v1/community/posts/${post}`).expect(204);
    });

    it("lets an admin list, and filters by type", async () => {
      const post = await newPost("Filter post");
      const note = (await as("reader").post(`/api/v1/community/posts/${post}/comments`).send({ body: `Filter comment ${stamp}` }).expect(201)).body.id as string;
      await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "Filter" }).expect(201);
      await act({ targetType: "COMMENT", targetId: note, action: "HIDE", reason: "Filter" }).expect(201);

      const asAdmin = await everything("admin");
      expect(asAdmin.map((entry) => entry.id)).toEqual(expect.arrayContaining([post, note]));
      const posts = await everything("moderator", "&type=post");
      expect(posts.every((entry) => entry.type === "post")).toBe(true);
      expect(posts.map((entry) => entry.id)).toContain(post);
      expect(posts.map((entry) => entry.id)).not.toContain(note);
      const comments = await everything("moderator", "&type=comment");
      expect(comments.every((entry) => entry.type === "comment")).toBe(true);
      expect(comments.map((entry) => entry.id)).toContain(note);
      await as("moderator").get("/api/v1/moderation/hidden?cursor=garbage").expect(422);
      for (const h of ["0", "2026-13-45T00:00:00.000Z"]) {
        const forged = Buffer.from(JSON.stringify({ h, t: "post", i: post })).toString("base64url");
        await as("moderator").get(`/api/v1/moderation/hidden?cursor=${forged}`).expect(422);
      }

      await act({ targetType: "COMMENT", targetId: note, action: "RESTORE", reason: "done" }).expect(201);
      await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "done" }).expect(201);
      await as("author").delete(`/api/v1/community/posts/${post}`).expect(204);
    });

    it("shows the latest hide after hide, restore, hide again", async () => {
      const post = await newPost("Hide twice");
      await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "First reason" }).expect(201);
      const first = (await everything("moderator")).find((entry) => entry.id === post)!;
      await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "Back again" }).expect(201);
      await new Promise((resolve) => setTimeout(resolve, 15));
      await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "Second reason" }).expect(201);
      const second = (await everything("moderator")).find((entry) => entry.id === post)!;
      expect(second.reason).toBe("Second reason");
      expect(new Date(second.hiddenAt).getTime()).toBeGreaterThan(new Date(first.hiddenAt).getTime());
      await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "done" }).expect(201);
      await as("author").delete(`/api/v1/community/posts/${post}`).expect(204);
    });

    it("closes an open report when restoring from the list", async () => {
      const post = await newPost("Report then restore");
      await as("reader").post("/api/v1/community/reports").send({ targetType: "POST", targetId: post, reason: "SPAM" }).expect(201);
      await prisma.post.update({ where: { id: post }, data: { moderationStatus: "HIDDEN" } });
      const row = (await everything("moderator")).find((entry) => entry.id === post)!;
      expect(row.reportCount).toBe(1);
      const restored = await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "Looks fine now" }).expect(201);
      expect(restored.body.closedReports).toBe(1);
      expect((await prisma.report.findFirst({ where: { targetId: post } }))?.status).toBe("RESOLVED");
      expect((await everything("moderator")).map((entry) => entry.id)).not.toContain(post);
      await as("author").delete(`/api/v1/community/posts/${post}`).expect(204);
    });

    it("breaks a tie on the same hide time by type and id, across a page boundary", async () => {
      const [a, b] = [await newPost("Tie A"), await newPost("Tie B")];
      for (const id of [a, b]) await act({ targetType: "POST", targetId: id, action: "HIDE", reason: "Tie" }).expect(201);
      // Force both to the very same, newest-possible hide time.
      await prisma.auditLog.updateMany({ where: { action: "community.hide", targetId: { in: [a, b] } }, data: { createdAt: new Date("2099-01-01T00:00:00.000Z") } });
      const expected = [a, b].sort();
      const page1 = await as("moderator").get("/api/v1/moderation/hidden?type=post&limit=1").expect(200);
      expect(page1.body.items.map((entry: Row) => entry.id)).toEqual([expected[0]]);
      const page2 = await as("moderator").get(`/api/v1/moderation/hidden?type=post&limit=1&cursor=${page1.body.nextCursor}`).expect(200);
      expect(page2.body.items.map((entry: Row) => entry.id)).toEqual([expected[1]]);
      for (const id of [a, b]) {
        await act({ targetType: "POST", targetId: id, action: "RESTORE", reason: "done" }).expect(201);
        await as("author").delete(`/api/v1/community/posts/${id}`).expect(204);
      }
    });

    it("lists a hidden comment on a hidden post, and refuses to hide twice", async () => {
      const post = await newPost("Both hidden");
      const note = (await as("reader").post(`/api/v1/community/posts/${post}/comments`).send({ body: `Both hidden comment ${stamp}` }).expect(201)).body.id as string;
      await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "Post hidden" }).expect(201);
      await act({ targetType: "COMMENT", targetId: note, action: "HIDE", reason: "Comment hidden" }).expect(201);
      const rows = await everything("moderator");
      expect(rows.find((entry) => entry.id === note)).toMatchObject({ type: "comment", post: { id: post } });
      expect(rows.map((entry) => entry.id)).toContain(post);
      expect((await act({ targetType: "POST", targetId: post, action: "HIDE", reason: "Again" }).expect(409)).body.error.code).toBe("ALREADY_HIDDEN");
      await act({ targetType: "COMMENT", targetId: note, action: "RESTORE", reason: "done" }).expect(201);
      await act({ targetType: "POST", targetId: post, action: "RESTORE", reason: "done" }).expect(201);
      await as("author").delete(`/api/v1/community/posts/${post}`).expect(204);
    });

    it("pages by keyset: a restore between pages skips and repeats nothing", async () => {
      const mine: string[] = [];
      for (const label of ["A", "B", "C", "D", "E"]) {
        const post = await newPost(`Paging ${label}`);
        await act({ targetType: "POST", targetId: post, action: "HIDE", reason: `Paging ${label}` }).expect(201);
        mine.push(post);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      const page1 = await as("moderator").get("/api/v1/moderation/hidden?type=post&limit=2").expect(200);
      expect(page1.body.items).toHaveLength(2);
      expect(page1.body.nextCursor).not.toBeNull();
      // Our five are the newest hides, so they head the list.
      const restored = page1.body.items[0].id as string;
      expect(mine).toContain(restored);
      await act({ targetType: "POST", targetId: restored, action: "RESTORE", reason: "Between pages" }).expect(201);

      const seen: string[] = page1.body.items.map((entry: { id: string }) => entry.id);
      let cursor: string | null = page1.body.nextCursor;
      while (cursor) {
        const next: { body: { items: Row[]; nextCursor: string | null } } = await as("moderator").get(`/api/v1/moderation/hidden?type=post&limit=2&cursor=${cursor}`).expect(200);
        seen.push(...next.body.items.map((entry) => entry.id));
        cursor = next.body.nextCursor;
      }
      expect(new Set(seen).size).toBe(seen.length);
      for (const id of mine) if (id !== restored) expect(seen).toContain(id);
      expect(seen.slice(2)).not.toContain(restored);

      for (const id of mine) {
        if (id !== restored) await act({ targetType: "POST", targetId: id, action: "RESTORE", reason: "cleanup" }).expect(201);
        await as("author").delete(`/api/v1/community/posts/${id}`).expect(204);
      }
    });
  });

  it("shows a public profile without account details", async () => {
    const profile = await http().get(`/api/v1/users/${ids.author}`).expect(200);
    expect(profile.body).toMatchObject({ id: ids.author, displayName: expect.any(String), posts: 1 });
    expect(profile.body).not.toHaveProperty("email");
    expect(profile.body).not.toHaveProperty("role");
  });
});
