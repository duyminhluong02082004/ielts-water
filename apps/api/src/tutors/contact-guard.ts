import { UnprocessableEntityException } from "@nestjs/common";

/**
 * TUT-03 — keeps lessons and payments on the platform: text a tutor or a
 * learner writes for each other (a profile, a booking note, a review) may
 * not carry a way to be reached elsewhere. Moving a deal off the platform is
 * where most tutoring scams start: no record, no refund, no report.
 */

const PATTERNS: { kind: "phone" | "email" | "link" | "handle"; pattern: RegExp }[] = [
  // Vietnamese mobile numbers, however they are spaced: 0912 345 678, 0912.345.678, +84 912345678.
  { kind: "phone", pattern: /(?:\+\s?84|\b0)(?:[\s.-]?\d){9}\b/ },
  { kind: "email", pattern: /[\w.+-]+\s?(?:@|\(at\)|\[at\])\s?[\w-]+\s?(?:\.|\(dot\)|\[dot\])\s?[a-z]{2,}/i },
  { kind: "link", pattern: /\b(?:https?:\/\/|www\.)\S+|\b(?:facebook|fb|zalo|t|m)\.(?:com|me)\/\S+/i },
  // "zalo 0912…", "sđt", "liên hệ qua telegram/messenger/whatsapp/zalo".
  { kind: "handle", pattern: /\b(?:zalo|telegram|whatsapp|messenger|viber|skype)\b|\bsđt\b|\bsdt\b|số điện thoại/i },
];

export type ContactFinding = { kind: "phone" | "email" | "link" | "handle"; match: string };

export function findContactInfo(text: string | null | undefined): ContactFinding | null {
  if (!text) return null;
  for (const { kind, pattern } of PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { kind, match: match[0] };
  }
  return null;
}

/** Throws a 422 naming the field, so the form can point at it. */
export function assertNoContactInfo(fields: Record<string, string | null | undefined>): void {
  for (const [field, value] of Object.entries(fields)) {
    const found = findContactInfo(value);
    if (found) {
      throw new UnprocessableEntityException({
        code: "CONTACT_INFO",
        message: "Contact details cannot be shared here: lessons and payments stay on IELTS Water.",
        details: { field, kind: found.kind },
      });
    }
  }
}
