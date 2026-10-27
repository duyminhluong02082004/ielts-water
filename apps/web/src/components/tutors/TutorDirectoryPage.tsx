"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { formatVnd, listTutors, SKILL_LABELS, type Skill, type TutorCard } from "../../lib/api/tutorsClient";
import { TutorAvatar, TutorBadges } from "./TutorParts";
import styles from "./Tutors.module.css";

const SKILLS = Object.keys(SKILL_LABELS) as Skill[];

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: TutorCard[]; total: number };

/**
 * TUT-01 — /tutors: tutors an admin has approved after checking their
 * identity and IELTS result. Booking comes with TUT-02.
 */
export function TutorDirectoryPage() {
  const [skill, setSkill] = useState<Skill | null>(null);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void listTutors({ skill: skill ?? undefined }).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", items: result.data.items, total: result.data.total } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [skill]);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          <section className={styles.hero}>
            <div className={styles.heroText}>
              <p className={styles.kicker}>Tutor đã xác minh</p>
              <h1 className={styles.title}>Học cùng tutor IELTS</h1>
              <p className={styles.lead}>Mỗi tutor ở đây đều được đội IELTS Water kiểm tra kết quả IELTS và phỏng vấn video trực tiếp trước khi hiển thị. Học phí trả qua nền tảng.</p>
              <div className={styles.trust}>
                <span>🎥 Phỏng vấn trực tiếp</span>
                <span>📄 Kiểm tra chứng chỉ</span>
                <span>🛡️ Thanh toán qua nền tảng</span>
              </div>
            </div>
            <Link href="/tutors/apply" className={styles.heroButton}>
              🎓 Trở thành tutor
            </Link>
          </section>

          <div className={styles.chips} role="group" aria-label="Kỹ năng">
            <button type="button" className={styles.chip} aria-pressed={skill === null} onClick={() => setSkill(null)}>
              Tất cả
            </button>
            {SKILLS.map((value) => (
              <button key={value} type="button" className={styles.chip} aria-pressed={skill === value} onClick={() => setSkill(value)}>
                {SKILL_LABELS[value]}
              </button>
            ))}
          </div>

          {state.kind === "loading" ? <p className={`${styles.hint} mt-6`}>Đang tải…</p> : null}
          {state.kind === "error" ? <p className={`${styles.error} mt-6`}>Chưa tải được danh sách tutor.</p> : null}
          {state.kind === "ready" && state.items.length === 0 ? (
            <div className={styles.empty}>
              <span aria-hidden="true">🎓</span>
              <p className={styles.emptyTitle}>{skill ? `Chưa có tutor ${SKILL_LABELS[skill]}` : "Chưa có tutor nào được duyệt"}</p>
              <p className={styles.hint}>Bạn là giáo viên IELTS? Gửi hồ sơ để trở thành một trong những tutor đầu tiên.</p>
              <Link href="/tutors/apply" className={styles.primary}>
                Gửi hồ sơ tutor
              </Link>
            </div>
          ) : null}
          {state.kind === "ready" && state.items.length > 0 ? (
            <div className={styles.grid}>
              {state.items.map((tutor) => (
                <Link key={tutor.id} href={`/tutors/${tutor.id}`} className={styles.card}>
                  <div className={styles.who}>
                    <TutorAvatar person={tutor.tutor} />
                    <div style={{ minWidth: 0 }}>
                      <p className={styles.name}>{tutor.tutor.displayName}</p>
                      <p className={styles.hint}>{tutor.teachingYears > 0 ? `${tutor.teachingYears} năm kinh nghiệm` : "Tutor mới"}</p>
                    </div>
                  </div>
                  <p className={styles.headline}>{tutor.headline}</p>
                  <TutorBadges tutor={tutor} />
                  <div className={styles.cardFoot}>
                    <span>{tutor.languages.length ? tutor.languages.join(" · ") : "Tiếng Việt"}</span>
                    {tutor.hourlyRateVnd ? (
                      <span>
                        <span className={styles.rate}>{formatVnd(tutor.hourlyRateVnd)}</span>/giờ
                      </span>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </ProductShell>
  );
}
