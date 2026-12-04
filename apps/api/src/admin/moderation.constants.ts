/**
 * ADM-01 — every number that decides when an account is locked, banned or
 * reminded, in one place so a policy change is one edit (and one doc line).
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Automatic lock: MORE THAN 3 counted reports — the 4th one locks the account. */
export const AUTO_LOCK_REPORT_THRESHOLD = 4;
/** Only reports from this far back count. */
export const AUTO_LOCK_WINDOW_MS = 90 * DAY_MS;
/** Anti-brigading: a reporter's account must be at least this old for the report to count. */
export const AUTO_LOCK_MIN_REPORTER_AGE_MS = 24 * HOUR_MS;

/** A suspended account that neither appeals nor is contacted within this long becomes a permanent ban. */
export const SUSPENSION_BAN_AFTER_MS = 30 * DAY_MS;
/** The one reminder before that, this long before the deadline. */
export const SUSPENSION_REMINDER_BEFORE_MS = 7 * DAY_MS;
/** How often the sweep looks for overdue suspensions and reminders. */
export const SUSPENSION_SWEEP_EVERY_MS = 6 * HOUR_MS;

/** A report notice to the reported person is sent at most this often per person. */
export const REPORTED_NOTICE_THROTTLE_MS = 24 * HOUR_MS;

/** Report details and evidence. */
export const REPORT_DETAILS_MIN = 20;
export const REPORT_DETAILS_MAX = 1000;
export const EVIDENCE_MAX_IMAGES = 3;
export const EVIDENCE_MAX_REFS = 5;
export const EVIDENCE_MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const EVIDENCE_URL_TTL_SECONDS = 300;

/** Appeals: at most this many in a day per person, up to 3 images, a text of this length. */
export const APPEALS_PER_DAY = 3;
export const APPEAL_MESSAGE_MIN = 20;
export const APPEAL_MESSAGE_MAX = 3000;

export { DAY_MS };
