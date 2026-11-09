import { avatarSrc, SKILL_LABELS, type TutorCard } from "../../lib/api/tutorsClient";
import styles from "./Tutors.module.css";

export function TutorAvatar({ person, large = false }: { person: { displayName: string; avatarUrl: string | null }; large?: boolean }) {
  const src = avatarSrc(person);
  const className = `${styles.avatar} ${large ? styles.avatarLarge : ""}`;
  // eslint-disable-next-line @next/next/no-img-element -- served by the API, not by next/image
  if (src) return <img src={src} alt="" className={className} />;
  return (
    <span className={className} aria-hidden="true">
      {person.displayName.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * What the badges may say: identity checked (and whether that check was the
 * development simulation), the band, the skills. Never more than the server
 * vouches for.
 */
export function TutorBadges({ tutor, showSkills = true, approved = true }: { tutor: Pick<TutorCard, "identityVerified" | "identityTestData" | "ieltsOverall" | "specialties">; showSkills?: boolean; approved?: boolean }) {
  return (
    <div className={styles.badges}>
      {/* Every listed tutor was approved after a review: photo, IELTS result and a video interview. */}
      {approved ? (
        <span className={`${styles.badge} ${styles.badgeVerified}`} title="Đội IELTS Water đã kiểm tra ảnh, kết quả IELTS và phỏng vấn video">
          ✓ Đã kiểm duyệt · phỏng vấn trực tiếp
        </span>
      ) : null}
      {tutor.identityVerified ? (
        tutor.identityTestData ? (
          <span className={`${styles.badge} ${styles.badgeTest}`} title="Xác minh bằng công cụ mô phỏng dành cho môi trường phát triển — không phải xác minh thật.">
            🧪 Xác minh thử nghiệm
          </span>
        ) : (
          <span className={`${styles.badge} ${styles.badgeVerified}`}>🪪 Đã xác minh eKYC</span>
        )
      ) : null}
      {tutor.ieltsOverall !== null ? <span className={`${styles.badge} ${styles.badgeBand}`}>IELTS {tutor.ieltsOverall.toFixed(1)}</span> : null}
      {showSkills
        ? tutor.specialties.map((skill) => (
            <span key={skill} className={`${styles.badge} ${styles.badgeSkill}`}>
              {SKILL_LABELS[skill]}
            </span>
          ))
        : null}
    </div>
  );
}

/** "★ 4.8 (12)" — or "Mới" before the first review, so a new tutor is not shown as badly rated. */
export function RatingSummary({ rating }: { rating: TutorCard["rating"] }) {
  if (!rating) return <span className={styles.ratingNew}>Chưa có đánh giá</span>;
  return (
    <span className={styles.rating} aria-label={`${rating.average.toFixed(1)} trên 5 sao, ${rating.count} đánh giá`}>
      <span aria-hidden="true">★</span> {rating.average.toFixed(1)} <span className={styles.ratingCount}>({rating.count})</span>
    </span>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <span className={styles.stars} aria-label={`${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} aria-hidden="true" className={star <= value ? styles.starOn : styles.starOff}>
          ★
        </span>
      ))}
    </span>
  );
}
