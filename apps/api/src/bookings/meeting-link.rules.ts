/**
 * TUT-04 — the meeting link of a confirmed lesson. The contact guard
 * (TUT-03) refuses every link in free text; a lesson still needs a room, so
 * this field takes only a link of the exact shape a video-call service gives
 * out for a room. The shape is the guard: no detection of "contact details"
 * is attempted (it cannot be done reliably inside a URL). Every part of the
 * link is either fixed, numeric, or a random-looking token that must pass a
 * strict check, so there is no free text left for a phone number, an email or
 * a chat name to hide in.
 *
 * Accepted shapes (host exact, path matched in full, query keys allowlisted):
 *  - Google Meet: meet.google.com/abc-defg-hij [?authuser=0&hs=122&pli=1&ijlm=<ms epoch>]
 *  - Zoom (zoom.us, usNNweb.zoom.us only): /j|s|w/<meeting id>, /wc/join/<id> [?pwd=<random token>&omn=<id>&from=addon]
 *  - Teams: teams.microsoft.com/l/meetup-join/19:meeting_<base64 of a GUID>@thread.v2|tacv2/<0 or epoch ms> (or the
 *    channel form 19:<32 hex>@thread.tacv2|skype) [?context={Tid,Oid,IsBroadcastMeeting,role}&p=…&anon=…&deeplinkId=…&btype=…],
 *    teams.microsoft.com or teams.live.com /meet/<id> [?p=<random token>&anon=…]
 * The one part that is not random is a numeric meeting id, which a tutor could pick to spell digits.
 */

export const MEETING_URL_MAX = 800;

export const MEETING_URL_ERROR = "Link buổi học phải là link mời họp nguyên bản của Google Meet, Zoom hoặc Microsoft Teams, không kèm chữ hay thông tin khác. Với Zoom hãy dùng link dạng zoom.us/j/<mã phòng họp>.";
export const MEETING_URL_TOO_LONG = `Link buổi học quá dài (tối đa ${MEETING_URL_MAX} ký tự).`;

export type MeetingUrlResult = { ok: true; url: string | null } | { ok: false; message: string };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TOKEN_WORDS = /zalo|gmail|yahoo|outlook|hotmail|tele|viber|whatsapp|facebook|insta|messenger|skype|kakao|discord|tiktok|wechat|signal/i;

type Service = "meet" | "zoom" | "teams";
type QueryRule = (value: string) => boolean;

function serviceOf(host: string): Service | null {
  if (host === "meet.google.com") return "meet";
  if (host === "zoom.us" || /^us\d{2}web\.zoom\.us$/.test(host)) return "zoom";
  if (host === "teams.microsoft.com" || host === "teams.live.com") return "teams";
  return null;
}

// ---- paths ---------------------------------------------------------------------------------------------------------

const MEET_PATH = /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
// Zoom meeting ids are 9-11 digits and never start with 0. (The personal room /my/<name> is free text: not accepted.)
const ZOOM_PATH = /^\/(?:(?:j|s|w)|wc\/join)\/[1-9]\d{8,10}$/;
// The Teams thread id as written (":" and "@", or %3a and %40; never double-encoded): a meeting's is the base64 of a
// GUID (48 characters), a channel's is 32 hex digits.
const TEAMS_JOIN_PATH = /^\/l\/meetup-join\/19(?::|%3[aA])(?:meeting_([A-Za-z0-9_-]{48})(?:@|%40)thread\.(?:v2|tacv2)|[0-9a-f]{32}(?:@|%40)thread\.(?:tacv2|skype))\/(?:0|1\d{12})$/;
const TEAMS_MEET_PATH = /^\/meet\/[1-9]\d{5,19}$/;

/** The token of a Teams meeting thread id must decode to a GUID: nobody can write text there. */
function teamsTokenIsGuid(token: string): boolean {
  return GUID.test(Buffer.from(token.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1"));
}

function pathOk(service: Service, host: string, path: string): boolean {
  // A Meet code is random letters; one that spells an app or mail name is someone's text.
  if (service === "meet") return MEET_PATH.test(path) && !TOKEN_WORDS.test(path.replace(/-/g, ""));
  if (service === "zoom") return ZOOM_PATH.test(path);
  if (TEAMS_MEET_PATH.test(path)) return true;
  const join = host === "teams.microsoft.com" ? TEAMS_JOIN_PATH.exec(path) : null;
  if (join === null) return false;
  return join[1] === undefined || teamsTokenIsGuid(join[1]);
}

// ---- query ---------------------------------------------------------------------------------------------------------

/** Percent-decodes up to 3 times; null when an escape is still left (more layers than a real link has) or is malformed. */
function fullyDecoded(value: string): string | null {
  let current = value;
  for (let round = 0; round <= 3; round += 1) {
    if (!/%/.test(current)) return current;
    if (round === 3) return null;
    try {
      current = decodeURIComponent(current);
    } catch {
      return null;
    }
  }
  return null;
}

/** Zoom's pwd and Teams' p are random tokens: letters and digits, no long digit run, no app or mail name inside. */
const randomToken = (shape: RegExp): QueryRule => (value) => shape.test(value) && !/\d{6,}/.test(value) && !TOKEN_WORDS.test(value);

/** Teams' context: JSON with only Tid (a GUID, required), Oid (a GUID), IsBroadcastMeeting (a boolean) and role. */
function teamsContext(value: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return false;
  const entries = Object.entries(parsed);
  if (!entries.some(([key]) => key === "Tid")) return false;
  return entries.every(([key, item]) => {
    if (key === "Tid" || key === "Oid") return typeof item === "string" && GUID.test(item);
    if (key === "IsBroadcastMeeting") return typeof item === "boolean";
    if (key === "role") return typeof item === "string" && ["a", "p", "attendee", "presenter"].includes(item);
    return false;
  });
}

const QUERY_RULES: Record<Service, Record<string, QueryRule>> = {
  meet: { authuser: (v) => /^(?:0|[1-9]\d?)$/.test(v), hs: (v) => /^[1-9]\d{0,3}$/.test(v), pli: (v) => /^[01]$/.test(v), ijlm: (v) => /^1\d{12}$/.test(v) },
  zoom: { pwd: randomToken(/^[A-Za-z0-9]{16,64}(?:\.1)?$/), omn: (v) => /^[1-9]\d{8,12}$/.test(v), from: (v) => v === "addon" },
  teams: { context: teamsContext, p: randomToken(/^[A-Za-z0-9]{8,40}$/), anon: (v) => v === "true" || v === "false", deeplinkId: (v) => GUID.test(v), btype: (v) => /^[a-z]$/.test(v) },
};

function queryOk(service: Service, search: string): boolean {
  if (search === "") return true;
  const seen = new Set<string>();
  for (const pair of search.slice(1).split("&")) {
    const at = pair.indexOf("=");
    if (at <= 0) return false;
    const key = pair.slice(0, at);
    const rule = Object.hasOwn(QUERY_RULES[service], key) ? QUERY_RULES[service][key] : undefined;
    if (!rule || seen.has(key)) return false;
    seen.add(key);
    const value = fullyDecoded(pair.slice(at + 1));
    if (value === null || !rule(value)) return false;
  }
  return true;
}

// ---- the whole link ------------------------------------------------------------------------------------------------

/** Trims; empty or null clears the link; anything else must be a room link of an allowed service. Returns the canonical link. */
export function parseMeetingUrl(input: string | null | undefined): MeetingUrlResult {
  const raw = (input ?? "").trim();
  if (raw === "") return { ok: true, url: null };
  if (raw.length > MEETING_URL_MAX) return { ok: false, message: MEETING_URL_TOO_LONG };
  const refuse = { ok: false, message: MEETING_URL_ERROR } as const;
  // Printable ASCII only (the URL parser would turn "。" into "." and drop tabs and newlines), no backslash, no
  // fragment, no trailing "?", and no "%" that is not an escape.
  if (/[^\x21-\x7e]/.test(raw) || raw.includes("\\") || raw.includes("#") || raw.endsWith("?") || /%(?![0-9a-f]{2})/i.test(raw)) return refuse;
  // The host is written in lowercase (the parser would lowercase it silently).
  if (!/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?]|$)/.test(raw)) return refuse;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return refuse;
  }
  const service = serviceOf(url.hostname);
  // A default port (:443) is dropped by the parser, so any port left is a non-default one.
  if (!service || url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return refuse;
  // Meet codes are lowercase (people paste them in capitals) and may be followed by a slash.
  if (service === "meet") url.pathname = url.pathname.toLowerCase().replace(/\/$/, "");
  if (!pathOk(service, url.hostname, url.pathname) || !queryOk(service, url.search)) return refuse;
  return { ok: true, url: url.href };
}

/** The link a lesson is held on: the lesson's own, else the tutor's default. Only a confirmed lesson has one to show. */
export function effectiveMeetingUrl(status: string, own: string | null, tutorDefault: string | null): string | null {
  return status === "CONFIRMED" ? own ?? tutorDefault ?? null : null;
}
