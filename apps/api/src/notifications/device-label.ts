/**
 * NOTIF-02 — "Chrome trên Windows" from a user agent. Coarse on purpose:
 * browser + OS is what a learner recognises, and the key it produces must not
 * change with every browser update (a version in it would announce a "new
 * sign-in" after each one). A client controls this string; it is only ever
 * shown back to the account that sent it.
 */
export function deviceFromUserAgent(userAgent: string | null): { key: string; label: string } {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /okhttp|Expo|ReactNative/i.test(ua)
              ? "Ứng dụng IELTS Water"
              : "Trình duyệt khác";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "hệ điều hành khác";
  return { key: `${browser}|${os}`, label: `${browser} trên ${os}` };
}
