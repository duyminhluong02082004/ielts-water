import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, type ApiFailure } from "./api";
import { clearAwaitingPayment } from "./premium";

/** The server's rule (apps/api/src/auth/password.ts). */
export const PASSWORD_MIN_LENGTH = 10;

/** Seconds before another code can be requested — the server's own cooldown. */
export const RESEND_COOLDOWN_SECONDS = 60;

export type Account = {
  id: string;
  email: string;
  displayName: string | null;
  role: "LEARNER" | "TEACHER" | "MODERATOR" | "ADMIN";
  emailVerified: boolean;
  createdAt: string;
  /** ACC-11: "/api/v1/auth/avatar?v=…" (own session only), or null. */
  avatarUrl: string | null;
  /** PLAN-01b: true for a LEARNER who has not done the entry test yet. Only GET /auth/me says so. */
  placementRequired?: boolean;
};

export type AccountState = { status: "loading" } | { status: "signed-out" } | { status: "signed-in"; account: Account } | { status: "offline" };

/**
 * What signing in or up led to: signed in, an error to show, or — when the
 * server requires a confirmed email (ACC-09) — a 6-digit code was emailed
 * and the code screen should open for that address.
 */
export type AuthOutcome =
  | { kind: "signed-in" }
  // ADM-01: `moderation` is set when the account is suspended (can appeal on the website) or banned for good.
  | { kind: "error"; message: string; moderation?: { kind: "suspended" | "banned"; contactEmail: string | null } }
  | { kind: "verify-email"; email: string };

type AccountContextValue = {
  state: AccountState;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<AuthOutcome>;
  register: (email: string, password: string, acceptTerms: true, displayName?: string) => Promise<AuthOutcome>;
  verifyEmail: (email: string, code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** The entry test has been submitted (or the server says it is not owed): lift the gate without another round trip. */
  markPlacementDone: () => void;
};

const AccountContext = createContext<AccountContextValue | null>(null);

/** Learner-facing reason for a failed sign-in or sign-up (the API's codes, in Vietnamese). */
export function authErrorMessage(failure: ApiFailure): string {
  if (failure.kind === "network") return "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
  switch (failure.code) {
    case "INVALID_CREDENTIALS":
      return "Email hoặc mật khẩu không đúng.";
    case "EMAIL_ALREADY_REGISTERED":
      return "Email này đã có tài khoản. Hãy đăng nhập.";
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Tài khoản tạm khoá do đăng nhập sai nhiều lần. Thử lại sau ít phút.";
    case "EMAIL_VERIFICATION_CODE_INVALID":
    case "PASSWORD_RESET_CODE_INVALID":
      return "Mã không đúng hoặc đã hết hạn. Nhập sai 5 lần thì mã bị khoá — khi đó hãy bấm Gửi lại mã.";
    case "ACCOUNT_DEACTIVATED":
      return "Tài khoản đang tạm khoá. Mở lại trên web nếu bạn muốn dùng tiếp.";
    case "ACCOUNT_SUSPENDED":
      return "Tài khoản của bạn đã bị khoá. Bạn có thể khiếu nại và gửi bằng chứng; nếu không khiếu nại trong 30 ngày kể từ khi bị khoá, tài khoản sẽ bị khoá vĩnh viễn.";
    case "ACCOUNT_BANNED":
      return "Tài khoản đã bị khoá vĩnh viễn.";
    case "VALIDATION_FAILED": {
      const fields = failure.fields ?? {};
      if (fields.acceptTerms) return "Bạn cần đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư để tạo tài khoản.";
      if (fields.newPassword || fields.password) return `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
      if (fields.code) return "Mã gồm đúng 6 chữ số.";
      if (fields.email) return "Email chưa đúng định dạng.";
      return "Thông tin chưa hợp lệ.";
    }
    default:
      if (failure.status === 429) return "Bạn thử quá nhiều lần. Đợi một chút rồi thử lại.";
      return "Đã có lỗi. Hãy thử lại.";
  }
}

/**
 * The account right after signing in or up. Only GET /auth/me says whether the entry test is still owed
 * (`placementRequired`), so ask it once; if that fails, fall back to what the sign-in itself returned.
 */
async function signedInAccount(fromSignIn: Account): Promise<Account> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const me = await api<Account>("/auth/me");
    if (me.ok) return me.data;
  }
  // /auth/me is down: the learner summary carries the same flag, and only a LEARNER can owe the test.
  if (fromSignIn.role === "LEARNER") {
    const summary = await api<{ placementRequired?: boolean }>("/learner/summary");
    if (summary.ok && typeof summary.data?.placementRequired === "boolean") return { ...fromSignIn, placementRequired: summary.data.placementRequired };
  }
  return fromSignIn;
}

/** The signed-in account, read once at launch from the session cookie (GET /auth/me) and shared. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const result = await api<Account>("/auth/me");
    if (result.ok) setState({ status: "signed-in", account: result.data });
    else if (result.failure.kind === "http" && result.failure.status === 401) setState({ status: "signed-out" });
    else setState({ status: "offline" });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api<Account>("/auth/me").then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ status: "signed-in", account: result.data });
      else if (result.failure.kind === "http" && result.failure.status === 401) setState({ status: "signed-out" });
      else setState({ status: "offline" });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthOutcome> => {
    const result = await api<Account>("/auth/login", { body: { email: email.trim(), password } });
    if (!result.ok) {
      // Right password, unconfirmed email: the server has just emailed a fresh code.
      const failure = result.failure;
      if (failure.kind === "http" && failure.code === "EMAIL_NOT_VERIFIED") {
        const sentTo = typeof failure.details?.email === "string" ? failure.details.email : email.trim();
        return { kind: "verify-email", email: sentTo };
      }
      if (failure.kind === "http" && (failure.code === "ACCOUNT_SUSPENDED" || failure.code === "ACCOUNT_BANNED")) {
        const contact = failure.details?.contactEmail;
        return {
          kind: "error",
          message: authErrorMessage(failure),
          moderation: { kind: failure.code === "ACCOUNT_BANNED" ? "banned" : "suspended", contactEmail: typeof contact === "string" ? contact : null },
        };
      }
      return { kind: "error", message: authErrorMessage(failure) };
    }
    setState({ status: "signed-in", account: await signedInAccount(result.data) });
    return { kind: "signed-in" };
  }, []);

  const register = useCallback(async (email: string, password: string, acceptTerms: true, displayName?: string): Promise<AuthOutcome> => {
    const name = displayName?.trim();
    const result = await api<Account | { verificationRequired: true; email: string }>("/auth/register", {
      body: { email: email.trim(), password, ...(name ? { displayName: name } : {}), acceptTerms },
    });
    if (!result.ok) return { kind: "error", message: authErrorMessage(result.failure) };
    // 202: no session yet — a code was emailed and signs the account in once entered.
    if ("verificationRequired" in result.data) return { kind: "verify-email", email: result.data.email };
    setState({ status: "signed-in", account: await signedInAccount(result.data) });
    return { kind: "signed-in" };
  }, []);

  const verifyEmail = useCallback(async (email: string, code: string) => {
    const result = await api<Account>("/auth/email-verification/verify", { body: { email, code } });
    if (!result.ok) return authErrorMessage(result.failure);
    setState({ status: "signed-in", account: await signedInAccount(result.data) });
    return null;
  }, []);

  const signOut = useCallback(async () => {
    await api("/auth/logout", { body: {} });
    // A payment the app was waiting for belongs to the account that is leaving.
    clearAwaitingPayment();
    setState({ status: "signed-out" });
  }, []);

  const markPlacementDone = useCallback(() => {
    setState((current) => (current.status === "signed-in" && current.account.placementRequired ? { status: "signed-in", account: { ...current.account, placementRequired: false } } : current));
  }, []);

  const value = useMemo(
    () => ({ state, refresh, signIn, register, verifyEmail, signOut, markPlacementDone }),
    [state, refresh, signIn, register, verifyEmail, signOut, markPlacementDone],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error("useAccount must be used inside <AccountProvider>");
  return value;
}

export function displayNameOf(account: Account): string {
  return account.displayName?.trim() || account.email.split("@")[0];
}
