import { redirect } from "next/navigation";

// ACC-11: the old account page split into /profile (who you are) and
// /settings (how the account behaves). Old links and bookmarks land here.
export default function Page() {
  redirect("/settings");
}
