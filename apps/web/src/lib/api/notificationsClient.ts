import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/notifications (NOTIF-02) — the signed-in
 * learner's own in-app notifications. The words come from the server, so
 * this client only carries them.
 */

export type NotificationIcon = "writing" | "speaking" | "listening" | "reading" | "security" | "vocabulary" | "community";

export type AppNotification = {
  id: string;
  category: "SECURITY" | "REQUESTED" | "PRODUCT";
  kind: string;
  icon: NotificationIcon;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationPreferences = {
  vocabularyDue: { enabled: boolean; preferredHour: number; timeZone: string };
};

type Result<T> = { ok: true; data: T } | { ok: false; status: number | null };

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      ...init,
      credentials: "include",
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

export function listNotifications(): Promise<Result<{ items: AppNotification[]; nextCursor: string | null; unreadCount: number }>> {
  return request("/notifications?limit=20");
}

export function getUnreadCount(): Promise<Result<{ unreadCount: number }>> {
  return request("/notifications/unread-count");
}

export function markNotificationsRead(ids: string[] | "all"): Promise<Result<{ unreadCount: number }>> {
  return request("/notifications/read", { method: "POST", body: JSON.stringify(ids === "all" ? { all: true } : { ids }) });
}

export function getNotificationPreferences(): Promise<Result<NotificationPreferences>> {
  return request("/notifications/preferences");
}

export function updateNotificationPreferences(preferences: NotificationPreferences): Promise<Result<NotificationPreferences>> {
  return request("/notifications/preferences", { method: "PUT", body: JSON.stringify(preferences) });
}
