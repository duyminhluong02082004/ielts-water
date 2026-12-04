import { cookies } from "next/headers";
import { getApiBaseUrl } from "../api/apiConfig";
import { decideGate, type ContentAccess, type ContentGateDecision, type ContentSkill } from "./gateDecision";

/**
 * ADM-02 — server-side: may this visitor open a lesson page right now?
 *
 * Asks the API (which owns the rule) rather than deciding here, forwarding the
 * visitor's session cookie so an admin can preview hidden content and a learner
 * with a draft in progress can finish it. Never cached: a hide must take effect
 * on the next request, with no rebuild. Fails OPEN — if the API cannot be reached
 * the page behaves as it did before ADM-02 (and the API still refuses to start a
 * hidden attempt), so a network blip never locks learners out of the exam page.
 */

/** The visitor's cookie header, to forward on a server-side API call. */
export async function serverCookie(): Promise<string | undefined> {
  const text = (await cookies()).toString();
  return text || undefined;
}

export async function getContentAccess(skill: ContentSkill, slug: string, cookie?: string): Promise<ContentAccess | null> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1/content/access/${skill}/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      ...(cookie ? { headers: { Cookie: cookie } } : {}),
    });
    if (!response.ok) return null;
    return (await response.json()) as ContentAccess;
  } catch {
    return null;
  }
}

export type ContentGate = ContentGateDecision & { cookie: string | undefined };

export async function contentGate(skill: ContentSkill, slug: string, options: { study?: boolean } = {}): Promise<ContentGate> {
  const cookie = await serverCookie();
  return { cookie, ...decideGate(skill, await getContentAccess(skill, slug, cookie), options) };
}

export type { ContentAccess, ContentSkill } from "./gateDecision";
