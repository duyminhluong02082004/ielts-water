import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { EMAIL_PROVIDER, type EmailProvider } from "../src/messaging/email-provider";
import { detectAvatarType } from "../src/auth/avatar";

// The smallest valid files of each type the profile picture accepts.
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x1a, 0, 0, 0]), Buffer.from("WEBPVP8 "), Buffer.alloc(14)]);

describe("profile picture type (ACC-11)", () => {
  it("reads the type from the file's own bytes", () => {
    expect(detectAvatarType(PNG)?.mime).toBe("image/png");
    expect(detectAvatarType(JPEG)?.mime).toBe("image/jpeg");
    expect(detectAvatarType(WEBP)?.mime).toBe("image/webp");
  });

  it("refuses anything else, whatever it is called", () => {
    expect(detectAvatarType(Buffer.from("GIF89a"))).toBeNull();
    expect(detectAvatarType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectAvatarType(Buffer.alloc(0))).toBeNull();
  });
});

/**
 * Against a real database and the configured object storage (MinIO locally):
 *   TEST_DATABASE_URL=postgresql://… npx vitest run test/avatar.e2e-spec.ts
 */
const DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!DATABASE_URL)("profile picture (ACC-11, real database + storage)", () => {
  const provider: EmailProvider = { send: async () => undefined };
  let app: INestApplication;
  let prisma: import("../src/prisma/prisma.service").PrismaService;
  let storage: import("../src/storage/storage.service").StorageService;
  const original = { DATABASE_URL: process.env.DATABASE_URL, AUTH_EMAIL_VERIFICATION: process.env.AUTH_EMAIL_VERIFICATION };
  const http = () => request(app.getHttpServer());
  const account = { email: `avatar-${Date.now()}@example.com`, password: "avatar-test-password-1" };
  const origin = "http://localhost:3000";
  let cookie = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    process.env.AUTH_EMAIL_VERIFICATION = "optional";
    const { AppModule } = await import("../src/app.module");
    const { PrismaService } = await import("../src/prisma/prisma.service");
    const { STORAGE_SERVICE } = await import("../src/storage/storage.service");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EMAIL_PROVIDER).useValue(provider).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("/api/v1");
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    storage = app.get(STORAGE_SERVICE);
    const response = await http().post("/api/v1/auth/register").send({ ...account, acceptTerms: true }).expect(201);
    cookie = String(response.headers["set-cookie"]).split(";")[0];
    expect(response.body.avatarUrl).toBeNull();
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { email: account.email } });
    await app?.close();
    process.env.DATABASE_URL = original.DATABASE_URL;
    if (original.AUTH_EMAIL_VERIFICATION === undefined) delete process.env.AUTH_EMAIL_VERIFICATION;
    else process.env.AUTH_EMAIL_VERIFICATION = original.AUTH_EMAIL_VERIFICATION;
  });

  const upload = (bytes: Buffer, name = "me.png") =>
    http().post("/api/v1/auth/avatar").set("Cookie", cookie).set("Origin", origin).attach("avatar", bytes, name);

  it("uploads, serves back the same bytes, and replaces the old picture in storage", async () => {
    const first = await upload(PNG).expect(200);
    expect(first.body.avatarUrl).toMatch(/^\/api\/v1\/auth\/avatar\?v=\d+$/);
    const served = await http().get("/api/v1/auth/avatar").set("Cookie", cookie).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(served.headers["content-type"]).toBe("image/png");
    expect(Buffer.compare(served.body as Buffer, PNG)).toBe(0);

    const firstKey = (await prisma.user.findUniqueOrThrow({ where: { email: account.email } })).avatarKey as string;
    const second = await upload(JPEG, "photo.jpg").expect(200);
    expect(second.body.avatarUrl).not.toBe(first.body.avatarUrl);
    await expect(storage.get(firstKey)).rejects.toBeTruthy();
  });

  it("refuses a file that is not a picture, and an oversized one", async () => {
    await upload(Buffer.from("definitely not an image"), "fake.png").expect(415);
    await upload(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)])).expect(413);
  });

  it("removes the picture, and nobody else can read anyone's", async () => {
    const removed = await http().delete("/api/v1/auth/avatar").set("Cookie", cookie).set("Origin", origin).expect(200);
    expect(removed.body.avatarUrl).toBeNull();
    await http().get("/api/v1/auth/avatar").set("Cookie", cookie).expect(404);
    await http().get("/api/v1/auth/avatar").expect(401);
  });
});
