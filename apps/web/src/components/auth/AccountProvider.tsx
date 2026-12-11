"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchAccount, logout as logoutRequest, type Account } from "../../lib/api/authClient";

/**
 * ACC-01 — who is signed in, for the whole app.
 *
 * Three states, not two, and the third is the one that matters:
 *
 *   "loading"      we have not asked the server yet
 *   "signed-out"   we asked, and nobody is signed in
 *   "signed-in"    we asked, and here is the account
 *
 * Collapsing "loading" into "signed-out" is the obvious simplification and it
 * produces a visible bug: every page load would flash "Đăng nhập" at a
 * signed-in learner before the answer arrives. The header renders nothing in
 * the account slot while loading for exactly that reason.
 *
 * There is deliberately no cached copy in localStorage. The session itself
 * lives in an httpOnly cookie the server can revoke, and a mirror of "who I
 * am" in storage the server cannot reach would go stale the moment a session
 * ended elsewhere — showing a learner as signed in when they are not.
 */

export type AccountState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; account: Account };

type AccountContextValue = {
  state: AccountState;
  /** Re-reads the session. Called after a successful sign-in or sign-up. */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  /** PLAN-01b: the server accepted the entry test, so the learner is no longer gated. */
  markPlacementDone: () => void;
};

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const result = await fetchAccount();

    // A network failure is treated as signed-out for display purposes — but
    // it is not written anywhere and the next refresh will correct it. The
    // alternative, staying in "loading" forever, leaves a permanently blank
    // account area with no way for the learner to sign in.
    if (!result.ok) {
      setState({ status: "signed-out" });
      return;
    }

    setState(result.account ? { status: "signed-in", account: result.account } : { status: "signed-out" });
  }, []);

  useEffect(() => {
    // Deferred, like every other client read in this app: server and first
    // client render stay identical, and the state write stays out of the
    // effect body.
    const timer = setTimeout(() => {
      void refresh();
    }, 0);

    return () => clearTimeout(timer);
  }, [refresh]);

  const signOut = useCallback(async () => {
    await logoutRequest();
    // Set regardless of what the request did: logging out is the state the
    // learner asked for, and a UI still showing them signed in after they
    // pressed it is worse than an optimistic local change.
    setState({ status: "signed-out" });
  }, []);

  const markPlacementDone = useCallback(() => {
    setState((previous) =>
      previous.status === "signed-in" ? { status: "signed-in", account: { ...previous.account, placementRequired: false } } : previous,
    );
  }, []);

  const value = useMemo<AccountContextValue>(
    () => ({ state, refresh, signOut, markPlacementDone }),
    [state, refresh, signOut, markPlacementDone],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const context = useContext(AccountContext);

  if (!context) {
    throw new Error("useAccount must be used inside <AccountProvider>.");
  }

  return context;
}
