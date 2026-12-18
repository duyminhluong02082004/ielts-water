"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./AppDownloadDialog.module.css";

type QrState = { kind: "loading" } | { kind: "ready"; svg: string } | { kind: "failed" };

/**
 * Opened from the hero's "Tải app Android" link: a QR code of the APK URL so a
 * learner on desktop can scan it with their phone, plus a direct download.
 * The QR is drawn in the browser (qrcode is loaded only when this opens).
 */
export function AppDownloadDialog({ url, onClose }: { url: string; onClose: () => void }) {
  const [qr, setQr] = useState<QrState>({ kind: "loading" });
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((mod) => mod.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }))
      .then((svg) => {
        if (!cancelled) setQr({ kind: "ready", svg });
      })
      .catch(() => {
        if (!cancelled) setQr({ kind: "failed" });
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    dialogRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return createPortal(
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className={styles.close} aria-label="Đóng" onClick={onClose}>
          ✕
        </button>
        <h2 id={titleId} className={styles.title}>
          Tải app IELTS Water cho Android
        </h2>
        <p className={styles.lead}>
          {qr.kind === "failed" ? "Bấm nút bên dưới để tải file cài đặt (APK)." : "Quét mã QR bằng camera điện thoại để tải file cài đặt (APK)."}
        </p>

        {qr.kind === "loading" ? <div className={`${styles.qrBox} ${styles.placeholder}`} aria-hidden="true" /> : null}
        {qr.kind === "ready" ? (
          <div className={styles.qrBox} role="img" aria-label="Mã QR tải app Android" dangerouslySetInnerHTML={{ __html: qr.svg }} />
        ) : null}

        <a href={url} className={styles.download} download>
          Tải trực tiếp
        </a>
        <p className={styles.hint}>Nếu điện thoại hỏi, hãy cho phép cài ứng dụng từ nguồn này.</p>
      </div>
    </div>,
    document.body,
  );
}
