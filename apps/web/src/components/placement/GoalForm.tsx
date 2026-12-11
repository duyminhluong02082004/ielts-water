"use client";

import { useState, type FormEvent } from "react";
import { saveGoal, type Goal } from "../../lib/api/placementClient";
import { formatBand, localToday, TARGET_BAND_OPTIONS } from "../../lib/placement/placementLabels";
import styles from "./Placement.module.css";

type GoalFormProps = {
  initial: Goal | null;
  onSaved: (goal: Goal) => void;
  submitLabel?: string;
};

/** Step 1: target band, exam date (optional) and weekly study hours. */
export function GoalForm({ initial, onSaved, submitLabel = "Tiếp tục" }: GoalFormProps) {
  const [targetBand, setTargetBand] = useState(initial ? String(initial.targetBand) : "");
  const [examDate, setExamDate] = useState(initial?.examDate ?? "");
  const [weeklyHours, setWeeklyHours] = useState(initial ? String(initial.weeklyHours) : "");
  const [errors, setErrors] = useState<{ targetBand?: string; examDate?: string; weeklyHours?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    const hours = Number(weeklyHours);
    if (!targetBand) next.targetBand = "Hãy chọn band mục tiêu.";
    if (!Number.isInteger(hours) || hours < 1 || hours > 40) next.weeklyHours = "Nhập số giờ từ 1 đến 40.";
    if (examDate && examDate < localToday()) next.examDate = "Ngày thi không thể ở quá khứ.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const result = await saveGoal({ targetBand: Number(targetBand), examDate: examDate || null, weeklyHours: hours });
    setSaving(false);
    if (result.ok) {
      onSaved(result.data);
      return;
    }
    setErrors({
      form:
        result.failure.kind === "not_authenticated"
          ? "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại."
          : "Chưa lưu được mục tiêu. Hãy kiểm tra kết nối và thử lại.",
    });
  }

  return (
    <form className={styles.card} onSubmit={handleSubmit} noValidate>
      <h2 className={styles.cardTitle}>Mục tiêu của bạn</h2>

      <label className={styles.field}>
        <span className={styles.label}>Band IELTS mục tiêu</span>
        <select className={styles.input} value={targetBand} onChange={(event) => setTargetBand(event.target.value)} aria-invalid={Boolean(errors.targetBand)}>
          <option value="">Chọn band…</option>
          {TARGET_BAND_OPTIONS.map((band) => (
            <option key={band} value={band}>
              {formatBand(band)}
            </option>
          ))}
        </select>
        {errors.targetBand ? <p className={styles.fieldError}>{errors.targetBand}</p> : null}
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Ngày thi dự kiến</span>
        <span className={styles.hint}>Không bắt buộc — chưa có lịch thi thì bỏ trống.</span>
        <input type="date" className={styles.input} value={examDate} min={localToday()} onChange={(event) => setExamDate(event.target.value)} aria-invalid={Boolean(errors.examDate)} />
        {errors.examDate ? <p className={styles.fieldError}>{errors.examDate}</p> : null}
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Số giờ học mỗi tuần</span>
        <span className={styles.hint}>Số giờ bạn thực sự có thể dành cho IELTS (1–40).</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={40}
          step={1}
          className={styles.input}
          value={weeklyHours}
          onChange={(event) => setWeeklyHours(event.target.value)}
          aria-invalid={Boolean(errors.weeklyHours)}
        />
        {errors.weeklyHours ? <p className={styles.fieldError}>{errors.weeklyHours}</p> : null}
      </label>

      {errors.form ? <p className={`${styles.notice} ${styles.noticeError}`} role="alert">{errors.form}</p> : null}

      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={saving}>
          {saving ? "Đang lưu…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
