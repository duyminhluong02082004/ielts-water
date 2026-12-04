"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "../auth/AccountProvider";
import { UserReportDialog } from "../community/UserReportDialog";
import { ProductShell } from "../layout/ProductShell";
import { formatVnd, getTutor, SKILL_LABELS, tutorReviews, type TutorCard, type TutorReviews } from "../../lib/api/tutorsClient";
import { BookingPanel } from "./BookingPanel";
import { RatingSummary, Stars, TutorAvatar, TutorBadges } from "./TutorParts";
import styles from "./Tutors.module.css";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; tutor: TutorCard & { bio: string } };

/** TUT-01 — /tutors/[id]: an approved tutor's page. Booking arrives with TUT-02. */
export function TutorProfilePage({ id }: { id: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reviews, setReviews] = useState<TutorReviews | null>(null);
  const { state: account } = useAccount();
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getTutor(id).then((result) => {
      if (!cancelled) setState(result.ok ? { kind: "ready", tutor: result.data } : result.status === 404 ? { kind: "missing" } : { kind: "error" });
    });
    void tutorReviews(id).then((result) => {
      if (!cancelled && result.ok) setReviews(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={`${styles.container} ${styles.narrow}`}>
          <Link href="/tutors" className={styles.back}>
            ← Tất cả tutor
          </Link>
          {state.kind === "loading" ? <p className={`${styles.hint} mt-6`}>Đang tải…</p> : null}
          {state.kind === "missing" ? <p className={`${styles.error} mt-6`}>Không tìm thấy tutor này, hoặc hồ sơ đang tạm ẩn.</p> : null}
          {state.kind === "error" ? <p className={`${styles.error} mt-6`}>Chưa tải được hồ sơ.</p> : null}
          {state.kind === "ready" ? (
            <>
              <section className={styles.profileHead}>
                <TutorAvatar person={state.tutor.tutor} large />
                <div style={{ flex: 1, minWidth: "14rem" }}>
                  <h1 className={styles.name} style={{ fontSize: "1.6rem" }}>
                    {state.tutor.tutor.displayName}
                  </h1>
                  <p className={styles.headline} style={{ marginTop: "0.25rem" }}>
                    {state.tutor.headline}
                  </p>
                  <p style={{ marginTop: "0.35rem" }}>
                    <a href="#reviews">
                      <RatingSummary rating={state.tutor.rating} />
                    </a>
                  </p>
                  <div className="mt-3">
                    <TutorBadges tutor={state.tutor} showSkills={false} />
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  {state.tutor.hourlyRateVnd ? (
                    <p>
                      <span className={styles.rate} style={{ fontSize: "1.5rem" }}>
                        {formatVnd(state.tutor.hourlyRateVnd)}
                      </span>
                      <span className={styles.hint}>/giờ</span>
                    </p>
                  ) : null}
                  <a href="#book" className={styles.primary}>
                    📅 Đặt lịch học
                  </a>
                  {account.status === "signed-in" && account.account.id !== state.tutor.tutor.id ? (
                    <p style={{ marginTop: "0.5rem" }}>
                      <button type="button" className={styles.hint} style={{ textDecoration: "underline" }} onClick={() => setReporting(true)}>
                        Báo cáo người dùng này
                      </button>
                    </p>
                  ) : null}
                </div>
              </section>

              <div id="book">
                <BookingPanel profileId={state.tutor.id} tutorUserId={state.tutor.tutor.id} />
              </div>

              <section className={styles.profileBody}>
                <p className={styles.sectionLabel}>Giới thiệu</p>
                <p className={styles.bio}>{state.tutor.bio}</p>
                <div className={styles.facts}>
                  <div className={styles.fact}>
                    <p className={styles.factValue}>{state.tutor.ieltsOverall?.toFixed(1) ?? "—"}</p>
                    <p className={styles.factLabel}>IELTS overall (đã kiểm tra)</p>
                  </div>
                  <div className={styles.fact}>
                    <p className={styles.factValue}>{state.tutor.teachingYears}</p>
                    <p className={styles.factLabel}>Năm kinh nghiệm</p>
                  </div>
                  <div className={styles.fact}>
                    <p className={styles.factValue}>{state.tutor.specialties.map((skill) => SKILL_LABELS[skill]).join(", ") || "—"}</p>
                    <p className={styles.factLabel}>Kỹ năng dạy</p>
                  </div>
                  <div className={styles.fact}>
                    <p className={styles.factValue}>{state.tutor.languages.join(", ") || "Tiếng Việt"}</p>
                    <p className={styles.factLabel}>Ngôn ngữ</p>
                  </div>
                </div>
                {state.tutor.identityTestData ? (
                  <p className={`${styles.hint} mt-4`}>🧪 Phần xác minh eKYC của hồ sơ này dùng công cụ mô phỏng của môi trường phát triển — không phải xác minh thật.</p>
                ) : null}
              </section>

              <section id="reviews" className={styles.profileBody}>
                <p className={styles.sectionLabel}>Đánh giá từ học viên</p>
                {reviews && reviews.count > 0 && reviews.average !== null ? (
                  <>
                    <div className={styles.reviewsSummary}>
                      <span className={styles.reviewsAverage}>{reviews.average.toFixed(1)}</span>
                      <Stars value={Math.round(reviews.average)} />
                      <span className={styles.hint}>{reviews.count} đánh giá</span>
                    </div>
                    <div className={styles.reviewList}>
                      {reviews.items.map((review) => (
                        <article key={review.id} className={styles.reviewItem}>
                          <div className={styles.reviewHead}>
                            <TutorAvatar person={review.learner} />
                            <strong>{review.learner.displayName}</strong>
                            <Stars value={review.rating} />
                            <span className={styles.hint}>{new Date(review.createdAt).toLocaleDateString("vi-VN")}</span>
                          </div>
                          {review.comment ? (
                            <p className={styles.bio} style={{ marginTop: "0.5rem" }}>
                              {review.comment}
                            </p>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className={styles.hint}>Chưa có đánh giá. Chỉ học viên đã học xong một buổi mới đánh giá được — nên mọi đánh giá ở đây đều từ buổi học thật.</p>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
      {reporting && state.kind === "ready" ? <UserReportDialog targetId={state.tutor.tutor.id} onClose={() => setReporting(false)} /> : null}
    </ProductShell>
  );
}
