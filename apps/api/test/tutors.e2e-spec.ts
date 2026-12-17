import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { createIdentityProvider, IDENTITY_PROVIDER, MockIdentityProvider } from "../src/tutors/identity/identity-provider";
import { detectDocumentType, missingForReview, nextStatus, safeFileName } from "../src/tutors/tutors.rules";
import { STORAGE_SERVICE, type StorageService } from "../src/storage/storage.service";

const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
const PDF = Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

describe("tutor rules (TUT-01)", () => {
  it("lists what is missing before review", () => {
    const empty = { hasPhoto: false, headline: "", bio: "", specialties: [], ieltsOverall: null, identityStatus: "NOT_STARTED" as const, documentKinds: [] };
    expect(missingForReview(empty)).toEqual(["photo", "headline", "bio", "specialties", "ieltsOverall", "ieltsResult"]);
    expect(
      missingForReview({ hasPhoto: true, headline: "Writing coach, band 8", bio: "x".repeat(80), specialties: ["WRITING"], ieltsOverall: 8, identityStatus: "VERIFIED", documentKinds: ["IELTS_RESULT"] }),
    ).toEqual([]);
  });

  it("allows each review decision only from the right status", () => {
    expect(nextStatus("SUBMITTED", "APPROVE")).toBe("APPROVED");
    expect(nextStatus("SUBMITTED", "REQUEST_CHANGES")).toBe("CHANGES_REQUESTED");
    expect(nextStatus("DRAFT", "APPROVE")).toBeNull();
    expect(nextStatus("APPROVED", "APPROVE")).toBeNull();
    expect(nextStatus("APPROVED", "SUSPEND")).toBe("SUSPENDED");
    expect(nextStatus("SUSPENDED", "REINSTATE")).toBe("APPROVED");
  });

  it("judges files by their bytes and cleans their names", () => {
    expect(detectDocumentType(PDF)?.mime).toBe("application/pdf");
    expect(detectDocumentType(Buffer.from("<html>not a pdf</html>"))).toBeNull();
    expect(safeFileName("C:\\Users\\me\\IELTS TRF.pdf")).toBe("IELTS TRF.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("")).toBe("document");
  });

  it("never runs the identity mock in production", () => {
    expect(() => createIdentityProvider({ NODE_ENV: "production", IDENTITY_PROVIDER: "mock" })).toThrow(/cannot run in production/);
    expect(createIdentityProvider({ NODE_ENV: "production" }).name).toBe("none");
    expect(createIdentityProvider({ NODE_ENV: "development" }).isTestMode).toBe(true);
    expect(() => createIdentityProvider({ NODE_ENV: "development", IDENTITY_PROVIDER: "acme" })).toThrow(/Unknown/);
  });
});

/**
 * Against a real database (files kept in memory): an application from draft
 * to approval, who may do what, and what the public sees.
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/tutors.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("verified tutors (TUT-01, real database)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  const files = new Map<string, Buffer>();
  const storage: StorageService = {
    isConfigured: true,
    put: async (key, body) => void files.set(key, body),
    get: async (key) => files.get(key) ?? Buffer.alloc(0),
    getSignedReadUrl: async (key) => `https://storage.test/${key}?sig=test`,
    delete: async (key) => void files.delete(key),
  };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const stamp = Date.now();
  const emails = { tutor: `tut-a-${stamp}@example.test`, learner: `tut-b-${stamp}@example.test`, admin: `tut-m-${stamp}@example.test` };
  const cookies = { tutor: "", learner: "", admin: "" };
  const ids = { tutor: "", learner: "", admin: "" };
  let profileId = "";
  let documentId = "";

  const as = (who: keyof typeof cookies) => ({
    get: (path: string) => http().get(path).set("Cookie", cookies[who]),
    post: (path: string) => http().post(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
    patch: (path: string) => http().patch(path).set("Cookie", cookies[who]).set("Origin", "http://localhost:3000"),
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue(provider)
      .overrideProvider(STORAGE_SERVICE)
      .useValue(storage)
      .overrideProvider(IDENTITY_PROVIDER)
      .useValue(new MockIdentityProvider("http://localhost:3000"))
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      const response = await http().post("/api/v1/auth/register").send({ email: emails[key], password: `tutor-test-password-${key}`, acceptTerms: true }).expect(201);
      cookies[key] = String(response.headers["set-cookie"]).split(";")[0];
      ids[key] = response.body.id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: "ADMIN" } });
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      await prisma.auditLog.deleteMany({ where: { actorId: ids.admin } });
      await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    }
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  it("starts empty and refuses a status written by the applicant", async () => {
    expect((await as("tutor").get("/api/v1/tutors/me").expect(200)).body).toMatchObject({ profile: null, identity: { testMode: true } });
    await as("tutor").patch("/api/v1/tutors/me").send({ status: "APPROVED" }).expect(400);
    const saved = await as("tutor")
      .patch("/api/v1/tutors/me")
      .send({ headline: "IELTS Writing coach, band 8.0", bio: "Tôi đã dạy IELTS Writing 6 năm, tập trung vào Task 2 và cách lập luận rõ ràng cho học viên band 5.5–6.5.", specialties: ["WRITING", "SPEAKING"], ieltsOverall: 8, teachingYears: 6, hourlyRateVnd: 350000 })
      .expect(200);
    profileId = saved.body.profile.id;
    expect(saved.body.profile.status).toBe("DRAFT");
    // Identity (eKYC) is optional: the reviewer vets the person instead.
    expect(saved.body.missing).toEqual(["photo", "ieltsResult"]);
    // A clear photo is part of the application: the reviewer checks it shows a face.
    await as("tutor").post("/api/v1/auth/avatar").attach("avatar", PNG, { filename: "me.png", contentType: "image/png" }).expect(200);
    expect((await as("tutor").get("/api/v1/tutors/me").expect(200)).body).toMatchObject({ hasPhoto: true, missing: ["ieltsResult"] });
    expect((await as("tutor").post("/api/v1/tutors/me/submit").expect(422)).body.error.code).toBe("INCOMPLETE");
  });

  it("accepts a certificate by its bytes only", async () => {
    await as("tutor").post("/api/v1/tutors/me/documents").field("kind", "IELTS_RESULT").attach("file", Buffer.from("<script>alert(1)</script>"), "trf.pdf").expect(422);
    const uploaded = await as("tutor").post("/api/v1/tutors/me/documents").field("kind", "IELTS_RESULT").attach("file", PDF, { filename: "IELTS TRF.pdf", contentType: "application/pdf" }).expect(201);
    documentId = uploaded.body.profile.documents[0].id;
    expect(uploaded.body.profile.documents[0]).toMatchObject({ kind: "IELTS_RESULT", mimeType: "application/pdf", fileName: "IELTS TRF.pdf" });
    expect(uploaded.body.profile.documents[0]).not.toHaveProperty("storageKey");
    await as("learner").get(`/api/v1/tutors/me/documents/${documentId}/url`).expect(404);
  });

  it("verifies identity through the provider, and only the owner closes their session", async () => {
    const started = await as("tutor").post("/api/v1/tutors/me/identity/start").expect(201);
    expect(started.body).toMatchObject({ testMode: true, redirectUrl: expect.stringContaining("/tutors/apply/identity-test?ref=mock_") });
    const reference = new URL(started.body.redirectUrl).searchParams.get("ref");
    await as("learner").post("/api/v1/tutors/me/identity/test-complete").send({ reference, outcome: "VERIFIED" }).expect(404);
    const done = await as("tutor").post("/api/v1/tutors/me/identity/test-complete").send({ reference, outcome: "VERIFIED" }).expect(200);
    expect(done.body.profile).toMatchObject({ identityStatus: "VERIFIED", identityTestData: true });
    await as("tutor").post("/api/v1/tutors/me/identity/test-complete").send({ reference, outcome: "FAILED" }).expect(409);
    // Nothing about the person's ID is kept: only the provider and its reference.
    const row = await prisma.tutorProfile.findUniqueOrThrow({ where: { id: profileId } });
    expect(Object.keys(row).filter((key) => /cccd|idNumber|face|selfie|image/i.test(key))).toEqual([]);
  });

  it("submits for review, then locks the application until a decision", async () => {
    expect((await as("tutor").post("/api/v1/tutors/me/submit").expect(200)).body.profile.status).toBe("SUBMITTED");
    expect((await as("tutor").patch("/api/v1/tutors/me").send({ bio: "changed" }).expect(409)).body.error.code).toBe("UNDER_REVIEW");
    await http().get(`/api/v1/tutors/${profileId}`).expect(404);
    expect((await http().get("/api/v1/tutors").expect(200)).body.items.map((item: { id: string }) => item.id)).not.toContain(profileId);
  });

  it("keeps the review queue to admins, audits document reads, and approves with a reason", async () => {
    await as("learner").get("/api/v1/admin/tutors").expect(403);
    await as("tutor").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE", note: "self" }).expect(403);
    const queue = await as("admin").get("/api/v1/admin/tutors").expect(200);
    expect(queue.body.find((item: { id: string }) => item.id === profileId)).toMatchObject({ email: emails.tutor, identityTestData: true, documents: [{ id: documentId }] });

    const link = await as("admin").get(`/api/v1/admin/tutors/documents/${documentId}/url`).expect(200);
    expect(link.body).toMatchObject({ url: expect.stringContaining("tutor-documents/"), expiresInSeconds: 120 });
    expect(await prisma.auditLog.count({ where: { actorId: ids.admin, action: "tutor.document.view", targetId: profileId } })).toBe(1);

    await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE" }).expect(400);
    // Approving needs the reviewer to confirm what they checked by eye.
    expect((await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE", note: "Đã kiểm tra." }).expect(422)).body.error.code).toBe("CHECKS_REQUIRED");
    await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE", note: "Đã kiểm tra.", checks: { photoClearFace: true, ieltsResultMatches: true } }).expect(400);
    const checks = { photoClearFace: true, ieltsResultMatches: true, videoInterviewed: true };
    expect((await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE", note: "Đã kiểm tra kết quả IELTS.", checks }).expect(200)).body.status).toBe("APPROVED");
    await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "APPROVE", note: "again", checks }).expect(409);
    const approval = await prisma.auditLog.findMany({ where: { actorId: ids.admin, action: "tutor.approve", targetId: profileId } });
    expect(approval).toHaveLength(1);
    expect(approval[0].metadata).toMatchObject({ checks });
    const bell = await as("tutor").get("/api/v1/notifications").expect(200);
    expect(bell.body.items[0]).toMatchObject({ title: "Hồ sơ tutor của bạn đã được duyệt", href: "/tutors/apply" });
  });

  it("lists an approved tutor publicly, without account details, marking test identity", async () => {
    const list = await http().get("/api/v1/tutors?skill=WRITING").expect(200);
    const card = list.body.items.find((item: { id: string }) => item.id === profileId);
    expect(card).toMatchObject({ identityVerified: true, identityTestData: true, ieltsOverall: 8, hourlyRateVnd: 350000 });
    expect(JSON.stringify(card)).not.toContain("@example.test");
    expect((await http().get("/api/v1/tutors?skill=READING").expect(200)).body.items.map((item: { id: string }) => item.id)).not.toContain(profileId);
    expect((await http().get(`/api/v1/tutors/${profileId}`).expect(200)).body.bio).toContain("Task 2");
    // A listed tutor edits their details, but not the checked band.
    await as("tutor").patch("/api/v1/tutors/me").send({ hourlyRateVnd: 400000 }).expect(200);
    expect((await as("tutor").patch("/api/v1/tutors/me").send({ ieltsOverall: 9 }).expect(422)).body.error.code).toBe("REVIEW_REQUIRED");
  });

  it("hides a suspended tutor and shows them again when reinstated", async () => {
    await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "SUSPEND", note: "Báo cáo từ học viên, đang xem xét." }).expect(200);
    await http().get(`/api/v1/tutors/${profileId}`).expect(404);
    await as("admin").post(`/api/v1/admin/tutors/${profileId}/review`).send({ decision: "REINSTATE", note: "Đã xem xét xong." }).expect(200);
    await http().get(`/api/v1/tutors/${profileId}`).expect(200);
  });

  it("approves without eKYC when the reviewer vetted the person", async () => {
    await prisma.user.update({ where: { id: ids.learner }, data: { avatarKey: `avatars/${ids.learner}/x.png`, avatarUpdatedAt: new Date() } });
    const other = await prisma.tutorProfile.create({ data: { userId: ids.learner, status: "SUBMITTED", headline: "Reading coach, band 7.5", bio: "x".repeat(90), specialties: ["READING"], ieltsOverall: 7.5, submittedAt: new Date() } });
    expect(other.identityStatus).toBe("NOT_STARTED");
    const checks = { photoClearFace: true, ieltsResultMatches: true, videoInterviewed: true };
    expect((await as("admin").post(`/api/v1/admin/tutors/${other.id}/review`).send({ decision: "APPROVE", note: "Đã phỏng vấn qua video.", checks }).expect(200)).body.status).toBe("APPROVED");
    expect((await http().get(`/api/v1/tutors/${other.id}`).expect(200)).body).toMatchObject({ identityVerified: false, identityTestData: false });
  });

  it("leaves the directory when the photo is removed", async () => {
    await http().delete("/api/v1/auth/avatar").set("Cookie", cookies.tutor).set("Origin", "http://localhost:3000").expect(200);
    await http().get(`/api/v1/tutors/${profileId}`).expect(404);
    expect((await http().get("/api/v1/tutors").expect(200)).body.items.map((item: { id: string }) => item.id)).not.toContain(profileId);
  });
});
