import { useEffect, useRef } from "react";

/**
 * A card that appears after its data loads is not in the page yet when the browser handles "#id", so a link like
 * /progress#weekly-plan lands at the top. Once the card is rendered (`ready`), scroll to it — once, and only
 * when the URL hash names it.
 */
export function useScrollToHashOnce(id: string, ready: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    if (window.location.hash !== `#${id}`) return;
    done.current = true;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [id, ready]);
}
