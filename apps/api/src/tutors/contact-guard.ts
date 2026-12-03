import { UnprocessableEntityException } from "@nestjs/common";

/**
 * TUT-03 — keeps lessons and payments on the platform: text a tutor or a
 * learner writes for each other (a profile, a booking note, a review) may
 * not carry a way to be reached elsewhere. Moving a deal off the platform is
 * where most tutoring scams start: no record, no refund, no report.
 *
 * Two surfaces:
 *  - "strict" (tutor profile, booking note, review): exactly the TUT-03 rules: any link, and any mention of a
 *    messaging app, is refused.
 *  - "community" (posts and comments): an ordinary link and a plain mention of an app ("mình học qua Telegram
 *    group") are fine; what is refused is a way to be reached: a phone number, an email, a link to a messaging
 *    or social contact (zalo.me, t.me, m.me, facebook/fb, wa.me, discord invite...) or to a shortener / link-in-bio
 *    page, "zalo 09xx", or an "@handle" next to an app name. The phone rule is the strict one: a list of band
 *    scores written like a phone number ("0.5 6.5 7.0 7.5 8.0") is refused too, an accepted trade-off, because any
 *    exception can be used to hide a number.
 *
 * Every pattern here runs on user text of up to tens of thousands of characters, so none may start anywhere in a
 * long run of word characters (that is quadratic): each is anchored on a boundary or on a literal.
 */

type Kind = "phone" | "email" | "link" | "handle";
export type ContactSurface = "strict" | "community";

const APPS = String.raw`(?:zalo|telegram|tele|whatsapp|messenger|viber|skype|instagram|insta|ig|tiktok|facebook|fb|discord)`;
const CONTACT_HOSTS = String.raw`(?:chat\.zalo\.me|zalo\.me|zaloapp\.com|t\.me|telegram\.(?:me|dog)|m\.me|messenger\.com|facebook\.com|fb\.com|fb\.me|fb\.watch|wa\.me|whatsapp\.com|discord\.gg|discord(?:app)?\.com/(?:invite|users)|instagram\.com|instagr\.am|ig\.me|tiktok\.com|line\.me|viber\.com|join\.skype\.com|msng\.link|bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|t\.co|s\.id|shorturl\.at|linktr\.ee)`;

type Rule = { kind: Kind; pattern: RegExp };

// Vietnamese mobile numbers, however they are spaced: 0912 345 678, 0912.345.678, +84 912345678.
const PHONE = /(?:\+\s?84|\b0)(?:[\s.-]?\d){9}\b/g;
// The left boundary changes nothing about what is found (a match from the middle of a token also matches from
// its start) but keeps the scan linear.
const EMAIL = /(?<![\w.+-])[\w.+-]+\s?(?:@|\(at\)|\[at\])\s?[\w-]+\s?(?:\.|\(dot\)|\[dot\])\s?[a-z]{2,}/gi;
// Community: no space before a bare "@" ("cảm ơn @minh.tran" is a mention, not an email); "(at)" / "[at]" may be spaced.
const COMMUNITY_EMAIL = /(?<![\w.+-])[\w.+-]+(?:@|\s?\(at\)|\s?\[at\])\s?[\w-]+\s?(?:\.|\(dot\)|\[dot\])\s?[a-z]{2,}/gi;

const STRICT: Rule[] = [
  { kind: "phone", pattern: PHONE },
  { kind: "email", pattern: EMAIL },
  { kind: "link", pattern: /\b(?:https?:\/\/|www\.)\S+|\b(?:facebook|fb|zalo|t|m)\.(?:com|me)\/\S+/gi },
  // "zalo 0912…", "sđt", "liên hệ qua telegram/messenger/whatsapp/zalo".
  { kind: "handle", pattern: /\b(?:zalo|telegram|whatsapp|messenger|viber|skype)\b|\bsđt\b|\bsdt\b|số điện thoại/gi },
];

const COMMUNITY: Rule[] = [
  { kind: "phone", pattern: PHONE },
  { kind: "email", pattern: COMMUNITY_EMAIL },
  // A host is only looked for at the start of a token: after a non-word, non-dot, non-hyphen character, with at
  // most a scheme, "www." and four sub-domain labels before it.
  { kind: "link", pattern: new RegExp(String.raw`(?<![\w.-])(?:https?://)?(?:www\.)?(?:[\w-]{1,63}\.){0,4}?${CONTACT_HOSTS}(?![\w-])\S*`, "gi") },
  {
    kind: "handle",
    pattern: new RegExp(
      [
        // "zalo 0912…" even when too short to be a phone number.
        String.raw`\b${APPS}\b[\s:.-]{0,5}(?:\+?\d[\s.-]?){6,}`,
        // "zalo: @minh", "@minh.ielts trên telegram".
        String.raw`\b${APPS}\b[^\n.]{0,15}(?<![\w.])@[\w.]{3,}`,
        String.raw`(?<![\w.])@[\w.]{3,}[^\n.]{0,15}\b${APPS}\b`,
        // "ig: minh.ielts", "fb: minh.tran.99", "zalo: minhtran99", "tele: minh_ielts": after a colon, a token with a
        // digit, dot or underscore is an account name, not a word.
        String.raw`\b${APPS}\b\s{0,2}:\s{0,2}(?=[\w.]{3,}(?![\w.]))(?=[a-z]*[\d._])[\w.]{3,}`,
      ].join("|"),
      "gi",
    ),
  },
];

export type ContactFinding = { kind: Kind; match: string };

export function findContactInfo(text: string | null | undefined, surface: ContactSurface = "strict"): ContactFinding | null {
  if (!text) return null;
  for (const { kind, pattern } of surface === "strict" ? STRICT : COMMUNITY) {
    for (const match of text.matchAll(pattern)) return { kind, match: match[0] };
  }
  return null;
}

/** Throws a 422 naming the field, so the form can point at it. */
export function assertNoContactInfo(fields: Record<string, string | null | undefined>, surface: ContactSurface = "strict"): void {
  for (const [field, value] of Object.entries(fields)) {
    const found = findContactInfo(value, surface);
    if (found) {
      throw new UnprocessableEntityException({
        code: "CONTACT_INFO",
        message: "Contact details cannot be shared here: lessons and payments stay on IELTS Water.",
        details: { field, kind: found.kind },
      });
    }
  }
}
