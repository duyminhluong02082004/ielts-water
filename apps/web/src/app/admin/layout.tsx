import type { ReactNode } from "react";
import { AdminShell } from "../../components/admin/AdminShell";

/** ADM-01 — every /admin/* page renders inside the admin shell (sidebar + access check). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
