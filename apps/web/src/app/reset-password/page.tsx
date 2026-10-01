import { redirect } from "next/navigation";

// ACC-09: resets are done with an emailed 6-digit code on /forgot-password.
// Links from the old reset emails land here and are sent to that page.
export default function Page() {
  redirect("/forgot-password");
}
