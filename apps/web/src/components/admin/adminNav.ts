import type { Account } from "../../lib/api/authClient";

export type AdminNavItem = { href: string; label: string; match: "exact" | "prefix"; roles: Account["role"][] };

/** ADM-01 — the admin sidebar. A moderator sees only the moderation queue. */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Tổng quan", match: "exact", roles: ["ADMIN"] },
  { href: "/admin/users", label: "Người dùng", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/content", label: "Nội dung", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/tutors", label: "Hồ sơ gia sư", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/payments", label: "Thanh toán", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/disputes", label: "Khiếu nại buổi học", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/appeals", label: "Khiếu nại tài khoản", match: "prefix", roles: ["ADMIN"] },
  { href: "/admin/moderation", label: "Kiểm duyệt", match: "prefix", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/audit", label: "Nhật ký", match: "prefix", roles: ["ADMIN"] },
];

export function isActive(item: AdminNavItem, pathname: string): boolean {
  return item.match === "exact" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Whether `role` may see `pathname`. Anything under /admin not in the list is ADMIN only. */
export function canSee(role: Account["role"], pathname: string): boolean {
  if (role === "ADMIN") return true;
  if (role === "MODERATOR") return pathname === "/admin/moderation" || pathname.startsWith("/admin/moderation/");
  return false;
}
