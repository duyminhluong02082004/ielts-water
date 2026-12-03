import { config as loadEnvFile } from "dotenv";
import { payosConfigFromEnv } from "../payments/payment-provider";
import { normalizePayosWebhookUrl, readConfirmWebhookReply } from "../payments/payos-webhook-setup";

/**
 * Registers the webhook URL with payOS (POST {base}/confirm-webhook). payOS sends
 * a signed test payload to that URL during the call, so the API must already be
 * reachable from the internet at the address given.
 *
 * Usage: npm run payos:webhook -- https://<host>/api/v1/payments/webhook/payos
 *        (a bare https origin also works; the path is appended)
 * Keys come from apps/api/.env or the process environment and are never printed.
 */

loadEnvFile({ quiet: true }); // apps/api/.env, when present; never overrides what is already set

async function main(): Promise<number> {
  let webhookUrl: string;
  let config: ReturnType<typeof payosConfigFromEnv>;
  try {
    webhookUrl = normalizePayosWebhookUrl(process.argv[2] ?? "");
    config = payosConfigFromEnv(process.env);
  } catch (error) {
    console.error(`payos:webhook FAILED - ${(error as Error).message}`);
    return 1;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${config.apiBase.replace(/\/+$/, "")}/confirm-webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-client-id": config.clientId, "x-api-key": config.apiKey },
      body: JSON.stringify({ webhookUrl }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    const result = readConfirmWebhookReply(response.status, body);
    if (!result.ok) {
      console.error(`payos:webhook FAILED - payOS answered ${result.code}: ${result.desc}`);
      console.error("Check that the URL is reachable from the internet and that the three payOS keys belong to one channel.");
      return 1;
    }
    const account = [result.accountName, result.accountNumberMasked].filter(Boolean).join(" / ");
    console.log(`payos:webhook OK - payOS accepted ${webhookUrl}${account ? ` (account: ${account})` : ""}`);
    return 0;
  } catch {
    const why = controller.signal.aborted ? "payOS did not answer within 20 s" : "payOS could not be reached";
    console.error(`payos:webhook FAILED - ${why}.`);
    return 1;
  } finally {
    clearTimeout(timer);
  }
}

main().then((code) => process.exit(code));
