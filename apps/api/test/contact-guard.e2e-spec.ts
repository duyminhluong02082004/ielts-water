import { describe, expect, it } from "vitest";
import { findContactInfo } from "../src/tutors/contact-guard";

// TUT-03 / QA8-007 — the contact guard, on its strict surfaces (tutor profile, booking note, review) and
// on the community surface (posts and comments). Pure: no database.

describe("contact guard, strict surfaces", () => {
  it("refuses phones, emails, any link and any messaging app", () => {
    expect(findContactInfo("gọi 0912 345 678")?.kind).toBe("phone");
    expect(findContactInfo("email a@b.com")?.kind).toBe("email");
    expect(findContactInfo("xem https://example.com/bai")?.kind).toBe("link");
    expect(findContactInfo("nhắn mình qua Telegram nhé")?.kind).toBe("handle");
  });

  it("reads spaced (at) / [at] emails", () => {
    expect(findContactInfo("mail minh (at) gmail (dot) com")?.kind).toBe("email");
    expect(findContactInfo("mail minh [at] gmail [dot] com")?.kind).toBe("email");
    expect(findContactInfo("mail minh(at)gmail.com")?.kind).toBe("email");
  });

  it("keeps the TUT-03 behaviour exactly, including digit runs with decimals", () => {
    expect(findContactInfo("0912.345.678")?.kind).toBe("phone");
    expect(findContactInfo("+84 912345678")?.kind).toBe("phone");
    expect(findContactInfo("Điểm mục tiêu: 0.5 6.5 7.0 7.5 8.0")?.kind).toBe("phone");
  });
});

// Accepted trade-off: a list of band scores written like a phone number ("0.5 6.5 7.0 7.5 8.0") is refused too, on
// both surfaces, because any exception for it can be used to hide a real number.
const BYPASSES = ["0.5 6.5 7.0 7.5 8.0", "0.9 1.2 3.4 5.6 7.8", "0 9 1 2 3 4 5 6 7.8", "add zalo mình nhé: 0.9 1.2 3.4 5.6 7.8", "09 12 34 5.6 78", "0912 345 6.7 8", "0.9.1.2.3.4.5.6.7.8", "+84 9.1 2345678"];

describe("phone numbers disguised with decimals are caught on both surfaces", () => {
  for (const text of BYPASSES) {
    it(text, () => {
      expect(findContactInfo(text)?.kind).toBe("phone");
      expect(findContactInfo(text, "community")?.kind).toBe("phone");
    });
  }
});

describe("contact guard, community surface", () => {
  const community = (text: string) => findContactInfo(text, "community");

  it("allows ordinary links and plain mentions of an app", () => {
    expect(community("Mình học qua Telegram group, rất hữu ích")).toBeNull();
    expect(community("Xem bài này https://www.ielts.org/about nhé")).toBeNull();
    expect(community("Mình thích nghe podcast trên Zalo hay Facebook")).toBeNull();
    expect(community("Các band: 5.5, 6.0, 6.5, 7.0, 7.5")).toBeNull();
  });

  it("still refuses phones and emails", () => {
    expect(community("liên hệ 0912 345 678")?.kind).toBe("phone");
    expect(community("mail me a@b.com")?.kind).toBe("email");
  });

  it("does not mistake an ordinary host for a contact host, and knows more apps", () => {
    expect(community("xem what.me/x và cat.me/y")).toBeNull();
    expect(community("https://tiktok.com/@minh")?.kind).toBe("link");
    expect(community("www.tiktok.com/@minh")?.kind).toBe("link");
    expect(community("ig: @minh.ielts")?.kind).toBe("handle");
    expect(community("@minh.ielts trên tiktok")?.kind).toBe("handle");
    expect(community("mình hay xem tiktok và ig")).toBeNull();
  });

  it("refuses links and handles to a messaging or social contact", () => {
    expect(community("inbox https://zalo.me/0912345678")?.kind).toBeDefined();
    expect(community("vào t.me/ielts_group")?.kind).toBe("link");
    expect(community("m.me/minh.tran")?.kind).toBe("link");
    expect(community("https://www.facebook.com/minh.tran.123")?.kind).toBe("link");
    expect(community("fb.com/minh")?.kind).toBe("link");
    expect(community("wa.me/84912345678")?.kind).toBeDefined();
    expect(community("https://discord.gg/abcd123")?.kind).toBe("link");
    expect(community("liên hệ zalo 0912 345 678")?.kind).toBeDefined();
    expect(community("zalo 123456")?.kind).toBe("handle");
    expect(community("telegram: @minh_ielts")?.kind).toBe("handle");
    expect(community("@minh.ielts trên telegram")?.kind).toBe("handle");
  });
});

describe("contact guard, community additions", () => {
  const community = (text: string) => findContactInfo(text, "community");

  it("refuses shorteners, link-in-bio pages and more contact hosts", () => {
    for (const text of ["https://bit.ly/3abc", "tinyurl.com/xyz", "cutt.ly/abc", "rb.gy/abc", "https://t.co/abc", "s.id/abc", "shorturl.at/abc", "linktr.ee/minh", "ig.me/m/minh", "instagr.am/minh", "fb.watch/abc", "discord.com/users/123", "msng.link/o/?minh"]) {
      expect(community(`xem ${text}`)?.kind, text).toBe("link");
    }
    expect(community("xem https://www.ielts.org/about và https://example.com/t.com")).toBeNull();
  });

  it("does not read a mention as an email, but still reads real and spaced-(at) emails", () => {
    expect(community("cảm ơn @minh.tran đã chia sẻ")).toBeNull();
    expect(community("mail minh.tran@gmail.com")?.kind).toBe("email");
    expect(community("mail minh (at) gmail (dot) com")?.kind).toBe("email");
    // strict is unchanged: a space before "@" still counts
    expect(findContactInfo("mail minh @gmail.com")?.kind).toBe("email");
  });

  it("reads an account name after an app and a colon as a handle", () => {
    for (const text of ["ig: minh.ielts", "fb: minh.tran.99", "zalo: minhtran99", "tele: minh_ielts", "insta: minh.ielts"]) expect(community(text)?.kind, text).toBe("handle");
    expect(community("Telegram: mình học nhóm này")).toBeNull();
    expect(community("Facebook: groups")).toBeNull();
  });
});

describe("contact guard stays fast on long text", () => {
  const big = 20_000;
  const inputs: Record<string, string> = {
    "a.a.a. …": "a.".repeat(big / 2),
    "aa.aa. …": "aa.".repeat(big / 3),
    "a…a": "a".repeat(big),
    "a-a-a- …": "a-".repeat(big / 2),
    "@a@a@a …": "@a".repeat(big / 2),
    "ig: aaa…": `ig: ${"a".repeat(big)}`,
    "ig:ig: …": "ig:".repeat(big / 3),
    "words with spaces": "word.word ".repeat(big / 10),
    "digits": "0".repeat(big),
    "0.0.0. …": "0.".repeat(big / 2),
  };
  for (const [name, text] of Object.entries(inputs)) {
    for (const surface of ["strict", "community"] as const) {
      it(`${name} (${surface}) under 200 ms`, () => {
        findContactInfo(text, surface); // warm-up, so a cold JIT cannot make CI flaky
        const started = performance.now();
        findContactInfo(text, surface);
        expect(performance.now() - started).toBeLessThan(200);
      });
    }
  }
});
