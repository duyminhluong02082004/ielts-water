"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef } from "react";
import styles from "./PagePreloader.module.css";

/** Shortest time the preloader stays up, so it reads as a moment, not a flicker. */
const MIN_BOOT_MS = 700;
const MIN_NAVIGATION_MS = 420;
const FADE_MS = 360;
/** A navigation that never lands (an error, a cancelled click) never traps the page. */
const NAVIGATION_TIMEOUT_MS = 6_000;

type Controller = { startNavigation: () => void; finish: () => void };

/**
 * The IELTS Water preloader: water rising inside the "W" tile. Shown on the
 * first load — it is in the server HTML, so it covers the page from the
 * very first frame — and on every page change (internal link clicks and
 * back/forward), until the new page has arrived.
 *
 * State lives on the element (data-state), not in React, so showing and
 * hiding it never re-renders the app. Without JavaScript a CSS fallback
 * fades the first-load cover on its own; the page is never stuck behind it.
 */
export function PagePreloader() {
  const ref = useRef<HTMLDivElement>(null);
  const controller = useRef<Controller | null>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let shownAt = performance.now();
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const clear = () => {
      if (hideTimer) clearTimeout(hideTimer);
      if (safetyTimer) clearTimeout(safetyTimer);
      hideTimer = safetyTimer = null;
    };

    const hide = (minimum: number) => {
      const state = element.dataset.state;
      if (state === "hidden" || state === "leaving") return;
      clear();
      const wait = Math.max(0, minimum - (performance.now() - shownAt));
      hideTimer = setTimeout(() => {
        element.dataset.state = "leaving";
        hideTimer = setTimeout(() => {
          element.dataset.state = "hidden";
        }, FADE_MS);
      }, wait);
    };

    // The page being shown, to tell a real back/forward from a #section jump.
    let lastPage = window.location.pathname + window.location.search;
    const onRouteChange = () => {
      lastPage = window.location.pathname + window.location.search;
    };

    controller.current = {
      startNavigation: () => {
        clear();
        shownAt = performance.now();
        element.dataset.state = "navigating";
        safetyTimer = setTimeout(() => hide(0), NAVIGATION_TIMEOUT_MS);
      },
      finish: () => {
        onRouteChange();
        hide(element.dataset.state === "boot" ? MIN_BOOT_MS : MIN_NAVIGATION_MS);
      },
    };

    // First load: done once the page and its assets have loaded.
    const booted = () => controller.current?.finish();
    if (document.readyState === "complete") booted();
    else window.addEventListener("load", booted, { once: true });

    // A page change starts with a click on an internal link… Listened for
    // in the capture phase: Next's <Link> calls preventDefault() in its own
    // handler (it navigates client-side), which runs before a bubbling
    // listener here would.
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || !anchor.href || anchor.target === "_blank" || anchor.hasAttribute("download") || anchor.dataset.noPreloader !== undefined) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same page (or only a #section on it): nothing to load.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      controller.current?.startNavigation();
    };

    // …or with the browser's back/forward buttons. Jumping to a #section
    // fires popstate too, but loads nothing — only a new path or query counts.
    const onPopState = () => {
      const page = window.location.pathname + window.location.search;
      if (page === lastPage) return;
      lastPage = page;
      controller.current?.startNavigation();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      clear();
      window.removeEventListener("load", booted);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      controller.current = null;
    };
  }, []);

  return (
    <>
      <div ref={ref} className={styles.preloader} data-state="boot" role="status" aria-live="polite" aria-label="Đang tải trang">
        <div className={styles.panel}>
          <svg className={styles.mark} viewBox="0 0 72 72" aria-hidden="true" focusable="false">
            <defs>
              <clipPath id={`${id}-tile`}>
                <rect x="0" y="0" width="72" height="72" rx="20" />
              </clipPath>
              {/* The water: a wave wide enough to slide, its level rising. */}
              <clipPath id={`${id}-water`}>
                <path
                  className={styles.wave}
                  d="M0 30 Q 9 24 18 30 T 36 30 T 54 30 T 72 30 T 90 30 T 108 30 T 126 30 T 144 30 V 120 H 0 Z"
                />
              </clipPath>
            </defs>
            <g clipPath={`url(#${id}-tile)`}>
              <rect width="72" height="72" className={styles.tile} />
              <text x="36" y="47" textAnchor="middle" className={styles.letterDry}>
                W
              </text>
              <g clipPath={`url(#${id}-water)`}>
                <rect width="72" height="72" className={styles.water} />
                <text x="36" y="47" textAnchor="middle" className={styles.letterWet}>
                  W
                </text>
              </g>
            </g>
          </svg>
          <p className={styles.name}>IELTS Water</p>
          <span className={styles.bar} aria-hidden="true">
            <span className={styles.barFill} />
          </span>
        </div>
      </div>
      {/* useSearchParams needs a Suspense boundary; only the watcher waits on it. */}
      <Suspense fallback={null}>
        <RouteWatcher onChange={() => controller.current?.finish()} />
      </Suspense>
    </>
  );
}

/** Calls `onChange` when the page has changed (path or query), not on first render. */
function RouteWatcher({ onChange }: { onChange: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const key = `${pathname}?${search}`;
  const first = useRef(key);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (key === first.current) return;
    first.current = key;
    onChangeRef.current();
  }, [key]);

  return null;
}
