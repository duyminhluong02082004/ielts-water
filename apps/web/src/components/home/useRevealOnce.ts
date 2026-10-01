"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Reveals a section the first time it scrolls into view, once. Sets
 * `data-reveal` on the element: "armed" (hidden, waiting) then "shown"; the
 * CSS does the animating. Written to the DOM, not to state, so revealing
 * never re-renders the section.
 *
 * Content is visible by default: nothing is hidden until this runs (before
 * the first paint), and nothing is hidden at all without IntersectionObserver
 * or with reduced motion — the section is never stuck invisible.
 */
export function useRevealOnce<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || element.dataset.reveal === "shown") return;
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    element.dataset.reveal = "armed";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        element.dataset.reveal = "shown";
        observer.disconnect();
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return ref;
}
