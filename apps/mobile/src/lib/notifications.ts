import type { Href } from "expo-router";
import { api } from "./api";

/**
 * NOTIF-02 on the app — the same in-app notifications as the website's bell:
 * AI results ready, security notices, vocabulary due. The words come from
 * the server; the app only carries them and opens where each one points.
 */

export type AppNotification = {
  id: string;
  category: "SECURITY" | "REQUESTED" | "PRODUCT";
  kind: string;
  icon: "writing" | "speaking" | "listening" | "reading" | "security" | "vocabulary" | "community";
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationPreferences = { vocabularyDue: { enabled: boolean; preferredHour: number; timeZone: string } };

export const listNotifications = () => api<{ items: AppNotification[]; nextCursor: string | null; unreadCount: number }>("/notifications?limit=30");

export const getUnreadCount = () => api<{ unreadCount: number }>("/notifications/unread-count");

export const markAllRead = () => api<{ unreadCount: number }>("/notifications/read", { body: { all: true } });

export const getPreferences = () => api<NotificationPreferences>("/notifications/preferences");

export const savePreferences = (preferences: NotificationPreferences) => api<NotificationPreferences>("/notifications/preferences", { method: "PUT", body: preferences });

/**
 * Where a notification opens on the app. The server writes website paths;
 * the ones the app has its own screen for open there, the rest (a Reading or
 * Listening review) open on the website.
 */
export function appRouteFor(href: string | null): { route: Href } | { web: string } | null {
  if (!href) return null;
  const writing = /^\/writing\/[^/]+\/submissions\/([^/?#]+)/.exec(href);
  if (writing) return { route: { pathname: "/writing/review/[attemptId]", params: { attemptId: writing[1] } } };
  const speaking = /^\/speaking\/sessions\/([^/?#]+)/.exec(href);
  if (speaking) return { route: { pathname: "/speaking/session/[attemptId]", params: { attemptId: speaking[1] } } };
  const post = /^\/community\/posts\/([^/?#]+)/.exec(href);
  if (post) return { route: { pathname: "/community/[postId]", params: { postId: post[1] } } };
  // MOB-11: Arena and the learner side of the tutor marketplace. Applying to teach, the tutor
  // dashboard and the admin queues (/tutors/apply, /tutors/dashboard, /admin/...) stay on the website.
  const match = /^\/arena\/matches\/([^/?#]+)/.exec(href);
  if (match) return { route: { pathname: "/arena/matches/[matchId]", params: { matchId: match[1] } } };
  if (/^\/arena(?:[/?#]|$)/.test(href)) return { route: "/arena" };
  if (/^\/leaderboard(?:[/?#]|$)/.test(href)) return { route: "/arena/leaderboard" };
  if (/^\/bookings(?:[/?#]|$)/.test(href)) return { route: "/tutors/bookings" };
  const tutor = /^\/tutors\/([^/?#]+)/.exec(href);
  if (tutor && !["apply", "dashboard"].includes(tutor[1])) return { route: { pathname: "/tutors/[profileId]", params: { profileId: tutor[1] } } };
  if (/^\/tutors\/?(?:[?#]|$)/.test(href)) return { route: "/tutors" };
  if (href.startsWith("/vocabulary")) return { route: "/vocabulary" };
  if (href.startsWith("/settings") || href.startsWith("/account")) return { route: "/account" };
  return { web: href };
}

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  return days < 7 ? `${days} ngày trước` : new Date(iso).toLocaleDateString("vi-VN");
}
