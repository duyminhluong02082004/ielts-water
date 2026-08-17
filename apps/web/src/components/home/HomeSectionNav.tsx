"use client";

import { useEffect, useState } from "react";
import styles from "../../styles/site.module.css";

const SECTIONS = [
  { id: "hero", label: "Trang chủ" },
  { id: "skills", label: "IELTS Skills" },
  { id: "tools", label: "Learning Tools" },
  { id: "hanh-trinh-hoc", label: "Learning Journey" },
] as const;

// A compact left-side up/down control so a learner can move between
// the four major Homepage sections without repeated mouse-wheel
// scrolling. Only ever shown on genuinely wide viewports (see the
// min-width media query on .sectionNav) — never forced onto tablet
// or mobile, where normal scrolling is still how the page works.
//
// State is tracked with one IntersectionObserver watching a thin
// band near the top of the viewport (just below the sticky header),
// not a hand-rolled scroll-position calculator. A section becomes
// active the moment its top crosses that band - deliberately not a
// vertically-centered band: a short final section (Learning Journey,
// followed only by the footer) may never have enough room below it
// to sit centered in the viewport, so a "must be centered" band
// would leave the navigator stuck on the second-to-last section
// forever. Top-crossing has no such edge case.
export function HomeSectionNav() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const elements = SECTIONS.map((section) => document.getElementById(section.id)).filter(
      (el): el is HTMLElement => el !== null,
    );

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const intersecting = entries.filter((entry) => entry.isIntersecting);

        if (intersecting.length === 0) return;

        const indices = intersecting
          .map((entry) => elements.findIndex((el) => el === entry.target))
          .filter((index) => index !== -1);

        if (indices.length === 0) return;

        // Furthest-down section currently crossing the band wins -
        // deterministic even on the rare frame where two sections
        // both briefly intersect during a fast scroll.
        setActiveIndex(Math.max(...indices));
      },
      { rootMargin: "-100px 0px -70% 0px", threshold: 0 },
    );

    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  function goTo(index: number) {
    const target = document.getElementById(SECTIONS[index].id);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const canGoUp = activeIndex > 0;
  const canGoDown = activeIndex < SECTIONS.length - 1;

  return (
    <nav className={styles.sectionNav} aria-label="Điều hướng theo phần trang chủ">
      <button
        type="button"
        className={styles.sectionNavBtn}
        onClick={() => canGoUp && goTo(activeIndex - 1)}
        disabled={!canGoUp}
        aria-label={canGoUp ? `Lên: ${SECTIONS[activeIndex - 1].label}` : "Đã ở phần đầu"}
      >
        ↑
      </button>

      <span className={styles.sectionNavDots} aria-hidden="true">
        {SECTIONS.map((section, index) => (
          <span
            key={section.id}
            className={`${styles.sectionNavDot} ${
              index === activeIndex ? styles.sectionNavDotActive : ""
            }`}
          />
        ))}
      </span>

      <button
        type="button"
        className={styles.sectionNavBtn}
        onClick={() => canGoDown && goTo(activeIndex + 1)}
        disabled={!canGoDown}
        aria-label={canGoDown ? `Xuống: ${SECTIONS[activeIndex + 1].label}` : "Đã ở phần cuối"}
      >
        ↓
      </button>
    </nav>
  );
}
