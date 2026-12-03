/**
 * Pure parts of `npm run payos:webhook`: turning what the owner typed into the
 * webhook URL payOS must call, and reading payOS's answer to /confirm-webhook.
 * No network and no environment here, so both are unit-tested.
 */

export const PAYOS_WEBHOOK_PATH = "/api/v1/payments/webhook/payos";

/**
 * Accepts the full webhook URL or a bare https origin (the path is appended).
 * Throws an Error with a message that is safe to print.
 */
export function normalizePayosWebhookUrl(input: string): string {
  const raw = (input ?? "").trim();
  if (!raw) throw new Error(`Give the public webhook URL, e.g. https://<host>${PAYOS_WEBHOOK_PATH}`);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`"${raw}" is not a valid URL.`);
  }
  if (url.protocol !== "https:") throw new Error("The webhook URL must be https (payOS does not call plain http).");
  if (url.username || url.password) throw new Error("The webhook URL must not contain a user name or password.");
  if (url.search || url.hash) throw new Error("The webhook URL must not have a query string or fragment.");
  const path = url.pathname.replace(/\/+$/, "");
  if (path === "") return `${url.origin}${PAYOS_WEBHOOK_PATH}`;
  if (path !== PAYOS_WEBHOOK_PATH) throw new Error(`The webhook URL must end with ${PAYOS_WEBHOOK_PATH} (or be a bare https origin).`);
  return `${url.origin}${PAYOS_WEBHOOK_PATH}`;
}

export type ConfirmWebhookResult =
  | { ok: true; accountName: string | null; accountNumberMasked: string | null }
  | { ok: false; code: string; desc: string };

/** Keeps only the last 4 characters of an account number. */
export function maskTail(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.length <= 4 ? "****" : `${"*".repeat(text.length - 4)}${text.slice(-4)}`;
}

/** Reads payOS's answer to POST /confirm-webhook. Never returns or echoes keys. */
export function readConfirmWebhookReply(status: number, body: unknown): ConfirmWebhookResult {
  const reply = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const code = reply.code === undefined || reply.code === null ? "unknown" : String(reply.code);
  const desc = typeof reply.desc === "string" && reply.desc ? reply.desc : "no reason given";
  if (status === 200 && code === "00") {
    const data = reply.data && typeof reply.data === "object" ? (reply.data as Record<string, unknown>) : {};
    return {
      ok: true,
      accountName: typeof data.accountName === "string" && data.accountName ? data.accountName : null,
      accountNumberMasked: maskTail(data.accountNumber),
    };
  }
  return { ok: false, code: status === 200 ? code : `HTTP ${status}${code === "unknown" ? "" : ` / ${code}`}`, desc };
}
