import type { JournalItem, PostAttachment } from "../../lib/api/communityClient";
import styles from "./Community.module.css";

const SKILL_NAMES = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" } as const;

export function formatMinutes(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} giờ ${minutes % 60} phút` : `${hours} giờ`;
}

function itemLabel(item: JournalItem): string {
  const where = item.task ? `Task ${item.task}` : item.part ? `Part ${item.part}` : item.section ? `Section ${item.section}` : null;
  return [SKILL_NAMES[item.skill], item.title ?? where].filter(Boolean).join(" · ");
}

function itemFacts(item: JournalItem): string[] {
  const facts: string[] = [];
  if (item.score !== null && item.maxScore) facts.push(`${item.score}/${item.maxScore}`);
  if (item.bandEstimate !== null) facts.push(`Band ${item.bandEstimate}`);
  if (item.wordCount) facts.push(`${item.wordCount} từ`);
  if (item.speakingSeconds) facts.push(`nói ${formatMinutes(item.speakingSeconds)}`);
  return facts;
}

/**
 * SOC-02 — the part of a post the server vouches for: a shared achievement,
 * or the day's submitted work under a journal entry. Labelled as verified so
 * a reader can tell it from what the author wrote.
 */
export function VerifiedAttachment({ attachment }: { attachment: PostAttachment | null }) {
  if (!attachment) return null;
  if (attachment.kind === "achievement") {
    return (
      <div className={styles.verified}>
        <span className={styles.verifiedIcon} aria-hidden="true">
          {attachment.icon}
        </span>
        <div>
          <p className={styles.verifiedTitle}>{attachment.title}</p>
          <p className={styles.hint}>{attachment.description}</p>
          <p className={styles.verifiedBadge}>✓ Xác thực từ kết quả luyện tập trên IELTS Water</p>
        </div>
      </div>
    );
  }
  if (attachment.kind === "journal") {
    return (
      <div className={styles.verified} style={{ display: "block" }}>
        <p className={styles.verifiedBadge} style={{ marginTop: 0 }}>
          ✓ Hoạt động đã làm trong ngày · {attachment.activities} bài{attachment.studySeconds ? ` · ${formatMinutes(attachment.studySeconds)}` : ""}
        </p>
        <ul className={styles.journalList}>
          {attachment.items.map((item, index) => (
            <li key={index}>
              <span>{itemLabel(item)}</span>
              {itemFacts(item).length ? <strong>{itemFacts(item).join(" · ")}</strong> : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return null;
}
