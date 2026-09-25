import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import { AppModule } from "../src/app.module";
import { ConsoleEmailProvider, EMAIL_PROVIDER, type EmailMessage } from "../src/messaging/email-provider";
import { MessagingService } from "../src/messaging/messaging.service";

// MSG-01: no HTTP route to hit — this is infrastructure future callers
// (ACC-04, ACC-05, MSG-02, SPK-06) inject. Like data-model.e2e-spec, this
// boots the real AppModule and asserts on the DI wiring and rendered content
// directly, against a stubbed EMAIL_PROVIDER so it runs without a real
// mailbox or vendor.

const sent: EmailMessage[] = [];

describe("Messaging (e2e, no database)", () => {
  let app: INestApplication;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    process.env.DATABASE_URL = "postgresql://ielts_water:ielts_water_dev@localhost:1/ielts_water";

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({
        send: (message: EmailMessage) => {
          sent.push(message);
          return Promise.resolve();
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  function reset() {
    sent.length = 0;
  }

  it("wires MessagingService.sendVerificationEmail to the bound EMAIL_PROVIDER", async () => {
    reset();
    const messaging = app.get(MessagingService);
    await messaging.sendVerificationEmail("learner@example.invalid", {
      displayName: "Lan",
      verifyUrl: "https://ielts-water.example/verify?token=abc",
      expiresInMinutes: 30,
    });

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("learner@example.invalid");
    expect(sent[0].subject).toContain("Xác thực email");
    expect(sent[0].text).toContain("https://ielts-water.example/verify?token=abc");
    expect(sent[0].text).toContain("30 phút");
    expect(sent[0].html).toContain("Chào Lan,");
  });

  it("sends the password reset email through the same seam", async () => {
    reset();
    const messaging = app.get(MessagingService);
    await messaging.sendPasswordResetEmail("learner@example.invalid", {
      displayName: null,
      resetUrl: "https://ielts-water.example/reset?token=xyz",
      expiresInMinutes: 15,
    });

    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toContain("Đặt lại mật khẩu");
    // No display name: falls back to the generic greeting rather than "null".
    expect(sent[0].html).toContain("Chào bạn,");
    expect(sent[0].text).toContain("15 phút");
  });

  it("escapes a display name before it reaches the HTML body (stored XSS)", async () => {
    // displayName is learner-chosen free text (ACC-02) with no HTML
    // sanitisation on input — this is the first place it is interpolated
    // into hand-built HTML rather than JSON or React, which auto-escapes.
    reset();
    const messaging = app.get(MessagingService);
    await messaging.sendVerificationEmail("learner@example.invalid", {
      displayName: "<script>alert(1)</script>",
      verifyUrl: "https://ielts-water.example/verify?token=abc",
      expiresInMinutes: 30,
    });

    expect(sent[0].html).not.toContain("<script>");
    expect(sent[0].html).toContain("&lt;script&gt;");
  });

  it("defaults EMAIL_PROVIDER to ConsoleEmailProvider when nothing overrides it", async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const defaultApp = moduleRef.createNestApplication();
    await defaultApp.init();

    expect(defaultApp.get(EMAIL_PROVIDER)).toBeInstanceOf(ConsoleEmailProvider);

    await defaultApp.close();
  });
});
