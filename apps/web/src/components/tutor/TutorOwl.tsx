import type { Ref } from "react";
import styles from "./TutorOwl.module.css";

export type OwlPose = "idle" | "look" | "wave" | "curious" | "thinking" | "answering" | "happy" | "sleep";

type Props = {
  pose: OwlPose;
  /** The pupils group; the widget moves it with CSS variables to follow the pointer. */
  pupilsRef?: Ref<SVGGElement>;
  className?: string;
  title?: string;
};

/**
 * The IELTS Water owl, drawn in SVG so every part can move on its own:
 * pupils follow the pointer, eyelids blink, the right wing waves, and the
 * eyes change shape for happy and sleeping poses. Poses are CSS classes.
 */
export function TutorOwl({ pose, pupilsRef, className, title }: Props) {
  const closedEyes = pose === "happy" || pose === "sleep";
  return (
    <svg
      viewBox="0 0 120 132"
      className={`${styles.owl} ${styles[pose] ?? ""} ${className ?? ""}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <radialGradient id="owl-body" cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#7d8cc0" />
          <stop offset="100%" stopColor="#4a5891" />
        </radialGradient>
        <radialGradient id="owl-face" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#f4f2fa" />
          <stop offset="100%" stopColor="#d9dbeb" />
        </radialGradient>
      </defs>

      <g className={styles.body}>
        {/* feet */}
        <ellipse cx="47" cy="124" rx="7" ry="3.5" fill="#f5a524" />
        <ellipse cx="73" cy="124" rx="7" ry="3.5" fill="#f5a524" />

        {/* body and face */}
        <ellipse cx="60" cy="80" rx="41" ry="44" fill="url(#owl-body)" />
        <ellipse cx="60" cy="66" rx="33" ry="25" fill="url(#owl-face)" />

        {/* hoodie */}
        <path d="M21 97 Q60 114 99 97 L100 116 Q60 133 20 116 Z" fill="#273369" />
        <path d="M37 99 Q60 108 83 99" fill="none" stroke="#3a4a8c" strokeWidth="3" strokeLinecap="round" />
        <text x="76" y="118" fontSize="6.5" fontWeight="800" fill="#c9d2f5" fontFamily="system-ui, sans-serif">
          IELTS
        </text>

        {/* right wing — waves */}
        <g className={styles.wing}>
          <ellipse cx="97" cy="96" rx="9" ry="17" transform="rotate(-18 97 96)" fill="#43518a" />
        </g>

        {/* book, held by the left wing */}
        <g>
          <rect x="31" y="92" width="25" height="29" rx="3" fill="#2f55d4" transform="rotate(-8 43 106)" />
          <rect x="53" y="94" width="3" height="26" rx="1" fill="#e9edfb" transform="rotate(-8 43 106)" />
          <text x="34" y="110" fontSize="6.5" fontWeight="800" fill="#ffffff" transform="rotate(-8 43 106)" fontFamily="system-ui, sans-serif">
            IELTS
          </text>
          <ellipse cx="29" cy="102" rx="8" ry="14" transform="rotate(20 29 102)" fill="#43518a" />
        </g>

        {/* cheeks */}
        <ellipse cx="33" cy="78" rx="5" ry="3" fill="#f2a7b6" opacity="0.45" />
        <ellipse cx="87" cy="78" rx="5" ry="3" fill="#f2a7b6" opacity="0.45" />

        {/* eyes */}
        <circle cx="44" cy="64" r="12.5" fill="#ffffff" />
        <circle cx="76" cy="64" r="12.5" fill="#ffffff" />
        {closedEyes ? (
          <g fill="none" stroke="#2a1a10" strokeWidth="3" strokeLinecap="round">
            {pose === "happy" ? (
              <>
                <path d="M37 66 Q44 58 51 66" />
                <path d="M69 66 Q76 58 83 66" />
              </>
            ) : (
              <>
                <path d="M37 65 Q44 69 51 65" />
                <path d="M69 65 Q76 69 83 65" />
              </>
            )}
          </g>
        ) : (
          <g ref={pupilsRef} className={styles.pupils}>
            <circle cx="44" cy="65" r="7.5" fill="#5a3418" />
            <circle cx="44" cy="65" r="4.5" fill="#160b05" />
            <circle cx="47" cy="62" r="2.4" fill="#ffffff" />
            <circle cx="76" cy="65" r="7.5" fill="#5a3418" />
            <circle cx="76" cy="65" r="4.5" fill="#160b05" />
            <circle cx="79" cy="62" r="2.4" fill="#ffffff" />
          </g>
        )}
        {!closedEyes ? (
          <g className={styles.lids} fill="#cfd2e6">
            <ellipse cx="44" cy="52" rx="13" ry="12.5" />
            <ellipse cx="76" cy="52" rx="13" ry="12.5" />
          </g>
        ) : null}

        {/* glasses */}
        <g fill="none" stroke="#1b2140" strokeWidth="3">
          <circle cx="44" cy="64" r="14.5" />
          <circle cx="76" cy="64" r="14.5" />
          <path d="M58.5 62 Q60 59.5 61.5 62" />
        </g>

        {/* beak */}
        <path d="M55.5 73 Q60 71 64.5 73 L60 81 Z" fill="#f5a524" />

        {/* graduation cap */}
        <path d="M33 33 Q60 47 87 33 L87 42 Q60 55 33 42 Z" fill="#222c5e" />
        <polygon points="60,13 102,26 60,39 18,26" fill="#1d2652" />
        <g className={styles.tassel}>
          <path d="M60 26 L95 30 L96 45" fill="none" stroke="#f5b335" strokeWidth="2" strokeLinecap="round" />
          <rect x="93.5" y="44" width="5" height="8" rx="2" fill="#f5b335" />
        </g>
        <circle cx="60" cy="26" r="2.5" fill="#f5b335" />
      </g>
    </svg>
  );
}
