"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { formatRelativeTime } from "../progress/progressLabels";
import {
  getUnreadCount,
  listNotifications,
  markNotificationsRead,
  type AppNotification,
  type NotificationIcon,
} from "../../lib/api/notificationsClient";
import { HeaderIcon, type HeaderIconName } from "./HeaderIcons";
import styles from "./HeaderNotifications.module.css";

const POLL_MS = 60_000;

const ICON: Record<NotificationIcon, HeaderIconName> = {
  writing: "writing",
  speaking: "speaking",
  listening: "listening",
  reading: "reading",
  vocabulary: "vocabulary",
  security: "shield",
  community: "community",
};

type ListState = { kind: "idle" } | { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: AppNotification[] };

/**
 * NOTIF-02 — the header bell. Signed-in learners only (there is nothing to
 * tell anyone else). While something is unread the bell rings in short
 * bursts every few seconds, until the learner opens it; opening marks
 * everything read. The unread count is polled gently — once a minute while
 * the tab is visible, on focus, and after each page change.
 */
export function HeaderNotifications() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<ListState>({ kind: "idle" });
  // What was unread when the panel opened — still highlighted after marking read.
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const rootRef = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async () => {
    const result = await getUnreadCount();
    if (result.ok) setUnread(result.data.unreadCount);
  }, []);

  // Poll while signed in: every minute when visible, on focus, on page change.
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const tick = () => {
      if (!cancelled && document.visibilityState === "visible") void refreshCount();
    };
    tick();
    const timer = setInterval(tick, POLL_MS);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [signedIn, pathname, refreshCount]);

  // Close on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openPanel = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setList({ kind: "loading" });
    const result = await listNotifications();
    if (!result.ok) {
      setList({ kind: "error" });
      return;
    }
    setFreshIds(new Set(result.data.items.filter((item) => !item.readAt).map((item) => item.id)));
    setList({ kind: "ready", items: result.data.items });
    // Seen: the bell stops ringing and the badge clears.
    if (result.data.unreadCount > 0) {
      const marked = await markNotificationsRead("all");
      setUnread(marked.ok ? marked.data.unreadCount : 0);
    } else {
      setUnread(0);
    }
  };

  if (!signedIn) return null;

  const ringing = unread > 0 && !open;
  const label = unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo";

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type="button"
        className={`${styles.bell} ${ringing ? styles.ringing : ""} ${open ? styles.bellOpen : ""}`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={() => void openPanel()}
      >
        <span className={styles.bellIcon}>
          <HeaderIcon name="bell" size={18} />
        </span>
        {unread > 0 ? (
          <span className={styles.badge} aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <section className={styles.panel} role="dialog" aria-label="Thông báo">
          <header className={styles.panelHead}>
            <p className={styles.panelTitle}>Thông báo</p>
            <Link href="/settings#notifications" className={styles.settingsLink} onClick={() => setOpen(false)}>
              Cài đặt
            </Link>
          </header>

          {list.kind === "loading" ? <p className={styles.state}>Đang tải…</p> : null}
          {list.kind === "error" ? <p className={styles.state}>Chưa tải được thông báo. Thử lại sau nhé.</p> : null}
          {list.kind === "ready" && list.items.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <HeaderIcon name="bell" size={22} />
              </span>
              <p className={styles.emptyTitle}>Chưa có thông báo nào</p>
              <p className={styles.emptyText}>Kết quả chấm Writing, nhận xét Speaking và các cảnh báo bảo mật sẽ xuất hiện ở đây.</p>
            </div>
          ) : null}
          {list.kind === "ready" && list.items.length > 0 ? (
            <ul className={styles.list}>
              {list.items.map((item) => {
                const content = (
                  <>
                    <span className={`${styles.itemIcon} ${item.category === "SECURITY" ? styles.itemIconSecurity : ""}`} aria-hidden="true">
                      <HeaderIcon name={ICON[item.icon] ?? "bell"} size={16} />
                    </span>
                    <span className={styles.itemText}>
                      <span className={styles.itemTitle}>{item.title}</span>
                      {item.body ? <span className={styles.itemBody}>{item.body}</span> : null}
                      <span className={styles.itemTime}>{formatRelativeTime(item.createdAt)}</span>
                    </span>
                    {freshIds.has(item.id) ? <span className={styles.newDot} aria-label="Mới" /> : null}
                  </>
                );
                return (
                  <li key={item.id}>
                    {item.href ? (
                      <Link href={item.href} className={`${styles.item} ${freshIds.has(item.id) ? styles.itemFresh : ""}`} onClick={() => setOpen(false)}>
                        {content}
                      </Link>
                    ) : (
                      <div className={`${styles.item} ${freshIds.has(item.id) ? styles.itemFresh : ""}`}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
