import Link from "next/link";
import type { EvidenceRef } from "../../lib/api/adminClient";
import { EVIDENCE_REF_LABELS } from "./adminLabels";
import styles from "./Admin.module.css";

/** In-platform evidence: a post (link to it), a comment (its post is not known here, so its id) or a lesson booking (id). */
export function EvidenceRefs({ refs }: { refs: EvidenceRef[] }) {
  if (refs.length === 0) return null;
  return (
    <ul className={`${styles.muted} mt-1`} style={{ listStyle: "disc", paddingLeft: "1.2rem" }}>
      {refs.map((ref) => (
        <li key={`${ref.kind}:${ref.id}`}>
          {EVIDENCE_REF_LABELS[ref.kind]}:{" "}
          {ref.kind === "POST" ? (
            <Link href={`/community/posts/${ref.id}`} style={{ color: "var(--color-brand-strong)" }}>
              Mở bài viết
            </Link>
          ) : (
            <span className={styles.mono}>{ref.id}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
