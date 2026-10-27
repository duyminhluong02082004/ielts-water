import { randomUUID } from "node:crypto";

/**
 * TUT-01 — identity verification (eKYC) behind one interface. The provider
 * runs the check on its own pages (ID card capture, liveness) and holds the
 * images; this application only ever sees a session reference and the
 * outcome. Nothing here accepts, stores or forwards an ID card number, an ID
 * card image or a face image.
 *
 * Which provider (and the legal consent text for processing CCCD and face
 * data) is a product-owner decision (SOC-00 §4). Until one is chosen:
 *   - development and test use MockIdentityProvider, whose results are marked
 *     as test data everywhere they appear;
 *   - production has no provider, and the identity step says so instead of
 *     pretending to work.
 */
export interface IdentityProvider {
  readonly name: string;
  /** True for the development mock: every result it produces is test data. */
  readonly isTestMode: boolean;
  /** Opens a verification session; the learner is sent to `redirectUrl`. */
  startSession(input: { userId: string; returnUrl: string }): Promise<{ reference: string; redirectUrl: string }>;
}

export const IDENTITY_PROVIDER = Symbol("IDENTITY_PROVIDER");

/**
 * Development only. The "verification" is a page of ours with two buttons
 * labelled as a simulation; it can never run in production (the factory
 * below refuses), so no fake check can reach real users.
 */
export class MockIdentityProvider implements IdentityProvider {
  readonly name = "mock";
  readonly isTestMode = true;

  constructor(private readonly webOrigin: string) {}

  async startSession(): Promise<{ reference: string; redirectUrl: string }> {
    const reference = `mock_${randomUUID()}`;
    return { reference, redirectUrl: `${this.webOrigin.replace(/\/+$/, "")}/tutors/apply/identity-test?ref=${encodeURIComponent(reference)}` };
  }
}

/** No provider configured: the step is unavailable, and says so. */
export class UnavailableIdentityProvider implements IdentityProvider {
  readonly name = "none";
  readonly isTestMode = false;

  startSession(): Promise<{ reference: string; redirectUrl: string }> {
    return Promise.reject(new IdentityUnavailableError());
  }
}

export class IdentityUnavailableError extends Error {
  constructor() {
    super("Identity verification is not available on this server yet.");
  }
}

/**
 * IDENTITY_PROVIDER=mock|none (default: mock outside production, none in
 * production). Asking for the mock in production is a configuration error
 * and stops the server, rather than quietly verifying no one.
 */
export function createIdentityProvider(env: { NODE_ENV?: string; IDENTITY_PROVIDER?: string; WEB_APP_ORIGIN?: string }): IdentityProvider {
  const production = env.NODE_ENV === "production";
  const choice = env.IDENTITY_PROVIDER?.trim() || (production ? "none" : "mock");
  if (choice === "mock") {
    if (production) throw new Error("IDENTITY_PROVIDER=mock cannot run in production: it does not verify anyone.");
    return new MockIdentityProvider(env.WEB_APP_ORIGIN || "http://localhost:3000");
  }
  if (choice === "none") return new UnavailableIdentityProvider();
  throw new Error(`Unknown IDENTITY_PROVIDER "${choice}". Supported: mock (development only), none.`);
}
