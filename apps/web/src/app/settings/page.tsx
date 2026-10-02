import type { Metadata } from "next";
import { SettingsPage } from "../../components/settings/SettingsPage";

export const metadata: Metadata = {
  title: "Cài đặt | IELTS Water",
};

export default function Page() {
  return <SettingsPage />;
}
