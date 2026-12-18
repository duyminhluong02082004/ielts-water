"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { AppDownloadDialog } from "./AppDownloadDialog";
import hero from "./HomeHero.module.css";

/**
 * MOB-09 — where the Android app (an APK from EAS Build) can be downloaded,
 * set at build time once a build is published against a public API. Unset,
 * the hero says the app is coming.
 */
const ANDROID_APK_URL = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || null;

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M11 18h2" />
    </svg>
  );
}

// Pointer position over the visual, as -1…1 from its centre plus the raw
// pixels for the highlight — written straight onto the element as CSS
// variables, so following the mouse never re-renders anything.
function followPointer(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const visual = event.currentTarget;
  const rect = visual.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  visual.style.setProperty("--mx", `${x}px`);
  visual.style.setProperty("--my", `${y}px`);
  visual.style.setProperty("--px", ((x / rect.width) * 2 - 1).toFixed(3));
  visual.style.setProperty("--py", ((y / rect.height) * 2 - 1).toFixed(3));
}

function resetPointer(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.setProperty("--px", "0");
  event.currentTarget.style.setProperty("--py", "0");
}

// Left = product value ("what IELTS Water helps you do"), right = brand
// manifesto ("what IELTS Water stands for") — two different jobs,
// deliberately not mixed. The right side is only the three brand slogans,
// nothing product-literal: layered cards that drift slowly on their own and
// lean towards the pointer.
export function HomeHero() {
  const [qrOpen, setQrOpen] = useState(false);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const closeQr = () => {
    setQrOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <section className={hero.hero}>
      <div className={hero.copy}>
        <h2 className={`${hero.title} ${hero.enter}`}>
          Học từ chính <span className={hero.accent}>câu mình làm sai.</span>
        </h2>

        <p className={`${hero.lead} ${hero.enter}`}>
          IELTS Water giúp bạn luyện đề theo đúng format thật, hiểu vì sao
          mình sai, và học lại đúng phần còn yếu — không chỉ chấm đúng/sai.
        </p>

        <div className={`${hero.actions} ${hero.enter}`}>
          <Link href="/reading" className={hero.cta}>
            Làm thử Reading
            <span className={hero.ctaArrow} aria-hidden="true">
              →
            </span>
          </Link>

          {ANDROID_APK_URL ? (
            // MOB-09: once an Android build is published, the chip opens a QR dialog
            // (the href stays as a no-JS fallback straight to the download).
            <a
              ref={triggerRef}
              href={ANDROID_APK_URL}
              className={hero.appLink}
              download
              aria-haspopup="dialog"
              onClick={(event) => {
                event.preventDefault();
                setQrOpen(true);
              }}
            >
              <PhoneIcon />
              Tải app Android
            </a>
          ) : (
            // Deliberately not shaped like a button — informational only,
            // so it can't be mistaken for a live control.
            <span className={hero.chip}>
              <PhoneIcon />
              App di động
              <span className={hero.chipTag}>Sắp ra mắt</span>
            </span>
          )}
        </div>
        {qrOpen && ANDROID_APK_URL ? <AppDownloadDialog url={ANDROID_APK_URL} onClose={closeQr} /> : null}
      </div>

      <div className={`${hero.visual} ${hero.enterVisual}`} onPointerMove={followPointer} onPointerLeave={resetPointer}>
        <div className={`${hero.layer} ${hero.layerPrimary}`}>
          <div className={`${hero.card} ${hero.cardPrimary}`}>
            <p className={hero.kicker}>IELTS WATER</p>
            <p className={hero.sloganPrimary}>
              Bứt phá giới hạn,
              <br />
              linh hoạt như nước.
            </p>
          </div>
        </div>

        <div className={`${hero.layer} ${hero.layerSecondary}`}>
          <div className={`${hero.card} ${hero.cardSecondary}`}>
            <p className={hero.sloganSecondary}>
              Bạn không cần template.
              <br />
              Bạn cần kỹ năng.
            </p>
          </div>
        </div>

        <div className={`${hero.layer} ${hero.layerAccent}`}>
          <div className={`${hero.card} ${hero.cardAccent}`}>
            <p className={hero.sloganAccent}>
              KỸ NĂNG
              <br />
              <span>&gt; HỌC TỦ</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
