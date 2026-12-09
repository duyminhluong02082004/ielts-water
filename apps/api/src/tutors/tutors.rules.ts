import { z } from "zod";

/**
 * TUT-01 — pure rules for tutor applications: what a profile needs before it
 * can be reviewed, which files are accepted as certificates, and which review
 * decision is allowed from which status.
 */

export const SKILLS = ["READING", "LISTENING", "WRITING", "SPEAKING"] as const;
export const DOCUMENT_KINDS = ["IELTS_RESULT", "TEACHING_CERTIFICATE", "DEGREE"] as const;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS = 6;
/** Admins read a document through a link this short-lived. */
export const DOCUMENT_URL_TTL_SECONDS = 120;

export const UpdateTutorProfileSchema = z
  .object({
    headline: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(4000).optional(),
    specialties: z.array(z.enum(SKILLS)).max(4).optional(),
    ieltsOverall: z.number().min(0).max(9).multipleOf(0.5).nullable().optional(),
    teachingYears: z.number().int().min(0).max(60).optional(),
    languages: z.array(z.string().trim().min(2).max(30)).max(6).optional(),
    hourlyRateVnd: z.number().int().min(0).max(10_000_000).nullable().optional(),
    // TUT-04: checked against the video-call allowlist in the service (null or "" clears it).
    defaultMeetingUrl: z.string().max(1000).nullable().optional(),
  })
  .strict();
export type UpdateTutorProfile = z.infer<typeof UpdateTutorProfileSchema>;

export const REVIEW_DECISIONS = ["APPROVE", "REQUEST_CHANGES", "REJECT", "SUSPEND", "REINSTATE"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/**
 * What the reviewer confirms by looking, before an approval: the profile
 * photo shows the applicant's face clearly, and the uploaded IELTS result
 * matches the band claimed. Recorded in the audit log with the decision.
 */
export const ReviewChecksSchema = z.object({ photoClearFace: z.literal(true), ieltsResultMatches: z.literal(true), videoInterviewed: z.literal(true) }).strict();

export const ReviewSchema = z
  .object({
    decision: z.enum(REVIEW_DECISIONS),
    // What the applicant reads; required, so a decision always comes with a reason.
    note: z.string().trim().min(3).max(2000),
    checks: ReviewChecksSchema.optional(),
  })
  .strict();

export type TutorStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED";

/** decision → [statuses it may be taken from, the status it leads to]. */
const TRANSITIONS: Record<ReviewDecision, [TutorStatus[], TutorStatus]> = {
  APPROVE: [["SUBMITTED"], "APPROVED"],
  REQUEST_CHANGES: [["SUBMITTED"], "CHANGES_REQUESTED"],
  REJECT: [["SUBMITTED"], "REJECTED"],
  SUSPEND: [["APPROVED"], "SUSPENDED"],
  REINSTATE: [["SUSPENDED"], "APPROVED"],
};

export function nextStatus(current: TutorStatus, decision: ReviewDecision): TutorStatus | null {
  const [from, to] = TRANSITIONS[decision];
  return from.includes(current) ? to : null;
}

/** Statuses in which the applicant edits and resubmits. */
export const EDITABLE: TutorStatus[] = ["DRAFT", "CHANGES_REQUESTED", "REJECTED"];

export type ReadinessInput = {
  /** A profile photo: learners see who teaches them, and the reviewer checks it shows a face. */
  hasPhoto: boolean;
  headline: string;
  bio: string;
  specialties: string[];
  ieltsOverall: number | null;
  identityStatus: "NOT_STARTED" | "PENDING" | "VERIFIED" | "FAILED";
  documentKinds: string[];
};

/**
 * What is still missing before review; empty means it can be submitted.
 * Identity (eKYC) is optional: without a provider, a tutor is vetted by the
 * reviewer instead: the photo, the IELTS result and a video interview.
 */
export function missingForReview(input: ReadinessInput): string[] {
  const missing: string[] = [];
  if (!input.hasPhoto) missing.push("photo");
  if (input.headline.trim().length < 10) missing.push("headline");
  if (input.bio.trim().length < 80) missing.push("bio");
  if (input.specialties.length === 0) missing.push("specialties");
  if (input.ieltsOverall === null) missing.push("ieltsOverall");
  if (!input.documentKinds.includes("IELTS_RESULT")) missing.push("ieltsResult");
  return missing;
}

/** Certificates: PDF, PNG or JPEG, judged by their bytes, not by the name or the declared type. */
export function detectDocumentType(bytes: Buffer): { mime: string; extension: string } | null {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("ascii") === "%PDF-") return { mime: "application/pdf", extension: "pdf" };
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", extension: "png" };
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", extension: "jpg" };
  return null;
}

/** A display name for an uploaded file: no path, no control characters, bounded. */
export function safeFileName(name: string | undefined): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const clean = [...base]
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join("")
    .trim();
  return (clean || "document").slice(0, 120);
}
