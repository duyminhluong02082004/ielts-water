import { avatarSrc, type Account } from "../../lib/api/authClient";

/** ACC-11 — the account's picture, or its initial on the brand tint when there is none. */
export function Avatar({ account, size = 32, className = "" }: { account: Pick<Account, "avatarUrl" | "displayName" | "email">; size?: number; className?: string }) {
  const src = avatarSrc(account);
  const name = account.displayName?.trim() || account.email;
  const initial = name.charAt(0).toUpperCase();
  return (
    <span
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-cyan-50 font-bold text-cyan-800 ring-1 ring-cyan-200 ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private, session-checked image; next/image would proxy it without the cookie.
        <img src={src} alt="" width={size} height={size} className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
}
