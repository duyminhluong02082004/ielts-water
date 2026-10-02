import type { Metadata } from "next";
import { ProfilePage } from "../../components/profile/ProfilePage";

export const metadata: Metadata = {
  title: "Hồ sơ | IELTS Water",
};

export default function Page() {
  return <ProfilePage />;
}
