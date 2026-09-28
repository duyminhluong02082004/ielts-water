import Link from "next/link";
import type { MouseEvent } from "react";

/**
 * The one consistent "back to home" affordance for a page that renders its
 * own immersive top bar instead of the shared `AppHeader` (`ProductShell`) —
 * Reading Study, Reading Exam/Review, and the Writing workspace/submissions
 * screens. Same label, same destination, same interaction everywhere it
 * appears, so a learner does not have to relearn "how do I get back" on
 * every different screen.
 *
 * A real `<Link>`, not a plain button: works with cmd/ctrl-click,
 * middle-click and "open in new tab" like any other link, and still points
 * somewhere even before any client JS attaches.
 */
export function BrandHomeLink({
  className,
  onNavigate,
}: {
  className?: string;
  /**
   * Called instead of the default navigation — e.g. the Reading exam page
   * confirms before abandoning an unsubmitted, timed attempt. Must perform
   * its own `router.push("/")` when it decides to proceed; omit for a page
   * with nothing at risk in leaving (Study Mode, Writing, review screens).
   */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link href="/" className={className} title="Về trang chủ IELTS Water" onClick={onNavigate}>
      IELTS Water
    </Link>
  );
}
