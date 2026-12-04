"use client";

import { useState } from "react";
import { reportUser } from "../../lib/api/adminClient";
import { REPORT_REASON_LABELS, USER_REPORT_REASONS } from "./communityLabels";
import type { ReportReason } from "../../lib/api/communityClient";
import styles from "./Community.module.css";

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const DETAILS_MIN = 20;

/** The API's error codes for reporting a person, in words a learner understands. */
function messageFor(code: string | undefined, status: number | null | undefined): string {
  if (code === "ALREADY_REPORTED") return "Bạn đã báo cáo người này rồi. Đội kiểm duyệt sẽ xem xét.";
  if (code === "OWN_CONTENT") return "Bạn không thể báo cáo chính mình.";
  if (code === "EVIDENCE_REQUIRED") return "Hãy đính kèm ít nhất một ảnh chụp màn hình.";
  if (code === "EVIDENCE_INVALID") return "Có nội dung đính kèm không hợp lệ.";
  if (code === "UNSUPPORTED_FILE") return "Chỉ nhận ảnh PNG, JPEG hoặc WebP.";
  if (code === "IMAGE_TOO_LARGE") return "Mỗi ảnh tối đa 3 MB.";
  if (code === "TOO_MANY_IMAGES") return "Tối đa 3 ảnh.";
  if (status === 429) return "Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai.";
  return "Chưa gửi được báo cáo. Hãy thử lại.";
}

/**
 * ADM-01 — report a person (tố cáo): a reason, a description of at least 20
 * characters and evidence — up to three screenshots. The reported person is not
 * told who reported them.
 */
export function UserReportDialog({ targetId, onClose }: { targetId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string }>({ kind: "idle" });

  const pick = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length > MAX_IMAGES) return setState({ kind: "error", message: "Tối đa 3 ảnh." });
    if (files.some((file) => !file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES)) return setState({ kind: "error", message: "Chỉ nhận ảnh (PNG, JPEG, WebP), mỗi ảnh tối đa 3 MB." });
    setState({ kind: "idle" });
    setImages(files);
  };

  const valid = reason !== null && details.trim().length >= DETAILS_MIN && images.length >= 1;

  const send = async () => {
    if (!reason || !valid) return;
    setState({ kind: "sending" });
    const result = await reportUser({ targetId, reason, details: details.trim(), refs: [], images });
    if (result.ok) setState({ kind: "sent" });
    else setState({ kind: "error", message: messageFor(result.code, result.status) });
  };

  return (
    <div className={styles.backdrop} role="presentation" onClick={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="user-report-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="user-report-title" className={styles.postTitle}>
          Tố cáo người dùng
        </h2>
        {state.kind === "sent" ? (
          <>
            <p className={`${styles.notice} mt-3`}>Cảm ơn bạn. Đội ngũ quản trị sẽ xem xét báo cáo cùng bằng chứng của bạn. Người bị báo cáo không biết ai đã báo cáo.</p>
            <div className={`${styles.row} mt-4`}>
              <span />
              <button type="button" className={styles.primary} onClick={onClose}>
                Đóng
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={`${styles.radioList} mt-3`} role="radiogroup" aria-label="Lý do">
              {USER_REPORT_REASONS.map((value) => (
                <label key={value} className={styles.radio}>
                  <input type="radio" name="user-report-reason" checked={reason === value} onChange={() => setReason(value)} />
                  {REPORT_REASON_LABELS[value]}
                </label>
              ))}
            </div>
            <textarea
              className={`${styles.textarea} mt-3`}
              style={{ minHeight: "5.5rem" }}
              maxLength={1000}
              placeholder={`Mô tả điều đã xảy ra (ít nhất ${DETAILS_MIN} ký tự)`}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              aria-label="Mô tả"
            />
            <p className={`${styles.hint} mt-1`}>{details.trim().length}/{DETAILS_MIN} ký tự tối thiểu</p>
            <label className={`${styles.hint} mt-3`} style={{ display: "block" }}>
              Ảnh chụp màn hình làm bằng chứng (bắt buộc, tối đa 3 ảnh, mỗi ảnh ≤ 3 MB)
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="mt-1 block" onChange={(event) => pick(event.target.files)} />
            </label>
            {images.length > 0 ? <p className={`${styles.hint} mt-1`}>Đã chọn {images.length} ảnh.</p> : null}
            {state.kind === "error" ? <p className={`${styles.error} mt-3`}>{state.message}</p> : null}
            <div className={`${styles.row} mt-4`}>
              <button type="button" className={styles.secondary} onClick={onClose}>
                Huỷ
              </button>
              <button type="button" className={styles.primary} disabled={!valid || state.kind === "sending"} onClick={send}>
                {state.kind === "sending" ? "Đang gửi…" : "Gửi báo cáo"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
