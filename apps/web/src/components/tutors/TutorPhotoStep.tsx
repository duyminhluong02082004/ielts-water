"use client";

import { useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { avatarSrc, uploadAvatar } from "../../lib/api/authClient";
import { cropAvatar } from "../../lib/profile/cropAvatar";
import styles from "./Tutors.module.css";

const DO = ["Nhìn thẳng, thấy rõ cả khuôn mặt", "Đủ sáng, không bị mờ", "Chỉ có mình bạn trong ảnh"];
const DONT = ["Khẩu trang, kính râm, mũ che mặt", "Ảnh nhóm, ảnh hoạt hình, logo", "Bộ lọc làm biến dạng khuôn mặt"];

/**
 * TUT-01 — the tutor's profile photo, required to apply. It is the same
 * picture as the account's (ACC-11) and is public on the tutor's page; the
 * reviewer confirms it shows the applicant's face clearly before approving.
 * It is not an identity check — that is the eKYC step, whose images we never keep.
 */
export function TutorPhotoStep({ done, number, onChanged }: { done: boolean; number: number; onChanged: () => void }) {
  const { state: account, refresh } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const src = account.status === "signed-in" ? avatarSrc(account.account) : null;
  const name = account.status === "signed-in" ? account.account.displayName || account.account.email : "";

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const result = await uploadAvatar(await cropAvatar(file));
      if (!result.ok) {
        setError(result.reason === "too_large" ? "Ảnh quá lớn." : result.reason === "unsupported" ? "Hãy dùng ảnh PNG, JPEG hoặc WebP." : "Chưa tải được ảnh. Hãy thử lại.");
        return;
      }
      await refresh();
      onChanged();
    } catch {
      setError("Không đọc được ảnh này. Hãy chọn ảnh khác.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.step}>
      <div className={styles.stepHead}>
        <span className={`${styles.stepNumber} ${done ? styles.stepDone : ""}`}>{done ? "✓" : number}</span>
        <h2 className={styles.stepTitle}>Ảnh đại diện rõ mặt</h2>
      </div>
      <div className={styles.photoStep}>
        <div className={styles.photoFrame}>
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
          {src ? <img src={src} alt="Ảnh đại diện hiện tại" /> : <span aria-hidden="true">{name.charAt(0).toUpperCase() || "?"}</span>}
        </div>
        <div className={styles.photoRules}>
          <p className={styles.hint}>Học viên sẽ thấy ảnh này trên trang của bạn. Đội duyệt kiểm tra ảnh rõ mặt trước khi duyệt hồ sơ.</p>
          <div className={styles.photoLists}>
            <ul>
              {DO.map((item) => (
                <li key={item}>✅ {item}</li>
              ))}
            </ul>
            <ul>
              {DONT.map((item) => (
                <li key={item}>🚫 {item}</li>
              ))}
            </ul>
          </div>
          <label className={styles.primary} style={{ cursor: busy ? "wait" : "pointer", alignSelf: "flex-start" }}>
            {busy ? "Đang tải ảnh…" : src ? "Đổi ảnh" : "Tải ảnh lên"}
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(event) => void choose(event.target.files?.[0])} />
          </label>
          {error ? <p className={styles.error}>{error}</p> : null}
        </div>
      </div>
    </section>
  );
}
