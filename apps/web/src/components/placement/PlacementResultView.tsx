import Link from "next/link";
import type { Goal, PlacementResult, PlacementRetake } from "../../lib/api/placementClient";
import { daysUntil, formatBand, formatExamDate, gapMessage, localToday, percent, questionTypeLabel } from "../../lib/placement/placementLabels";
import { practiseTypeHref } from "../../lib/plan/planLabels";
import { RETAKE_CAVEAT, comparisonRows, formatDate, retakeLine } from "../../lib/progress/bandProgressLabels";
import styles from "./Placement.module.css";

type PlacementResultViewProps = {
  result: PlacementResult;
  goal: Goal | null;
  /** The result before this one, when there is one (PLAN-03). */
  previous?: PlacementResult | null;
  /** Whether a new sitting is open (PLAN-03); defaults to open. */
  retake?: PlacementRetake;
  onRetake: () => void;
  /** Opens the goal editor without starting a test; always available. */
  onEditGoal?: () => void;
};

/** The baseline: estimated bands, the distance to the goal and how each question type went. */
export function PlacementResultView({ result, goal, previous = null, retake = { availableNow: true, nextAvailableAt: null }, onRetake, onEditGoal }: PlacementResultViewProps) {
  const reading = result.byType.filter((row) => row.skill === "READING");
  const listening = result.byType.filter((row) => row.skill === "LISTENING");
  const examDays = goal?.examDate ? daysUntil(goal.examDate, localToday()) : null;
  const retakeCopy = retakeLine(retake);

  return (
    <div className={styles.narrow}>
      <p className={styles.eyebrow}>Kết quả kiểm tra đầu vào</p>
      <h1 className={styles.title}>Trình độ hiện tại của bạn (ước tính)</h1>

      <section className={styles.card} aria-label="Band ước tính">
        <div className={styles.bands}>
          <div className={styles.band}>
            <span className={styles.bandValue}>{formatBand(result.reading.band)}</span>
            <span className={styles.bandLabel}>Reading</span>
            <span className={styles.bandSub}>
              {result.reading.correct}/{result.reading.total} câu đúng
            </span>
          </div>
          <div className={styles.band}>
            <span className={styles.bandValue}>{formatBand(result.listening.band)}</span>
            <span className={styles.bandLabel}>Listening</span>
            <span className={styles.bandSub}>
              {result.listening.correct}/{result.listening.total} câu đúng
            </span>
          </div>
          <div className={`${styles.band} ${styles.bandOverall}`}>
            <span className={styles.bandValue}>{formatBand(result.overallBand)}</span>
            <span className={styles.bandLabel}>Tổng (ước tính)</span>
            <span className={styles.bandSub}>trung bình 2 kỹ năng</span>
          </div>
        </div>
        <p className={styles.muted} style={{ marginTop: 12 }}>
          Đây là band ước tính từ một bài ngắn ({result.reading.total} câu Reading, {result.listening.total} câu Listening), quy đổi theo thang điểm IELTS. Nó cho bạn điểm xuất phát, không phải kết quả thi thật — Writing và Speaking chưa được tính.
        </p>
      </section>

      {previous ? (
        <section className={styles.card} aria-label="So với lần trước">
          <h2 className={styles.cardTitle}>So với lần trước ({formatDate(previous.takenAt)})</h2>
          <table className={styles.compare}>
            <thead>
              <tr>
                <th scope="col">Kỹ năng</th>
                <th scope="col">Lần trước</th>
                <th scope="col">Lần này</th>
                <th scope="col">Thay đổi</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows(previous, result).map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.from}</td>
                  <td>{row.to}</td>
                  <td className={row.delta.startsWith("+") ? styles.deltaUp : row.delta.startsWith("-") ? styles.deltaDown : undefined}>{row.delta}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.muted} style={{ marginTop: 12 }}>
            {RETAKE_CAVEAT}
          </p>
        </section>
      ) : null}

      {goal ? (
        <section className={styles.card} aria-label="Khoảng cách tới mục tiêu">
          <h2 className={styles.cardTitle}>Khoảng cách tới mục tiêu</h2>
          <p className={styles.lead} style={{ marginTop: 8 }}>
            {gapMessage(goal.targetBand, result.overallBand)}
          </p>
          <div className={styles.goalStrip}>
            <span>Mục tiêu: {formatBand(goal.targetBand)}</span>
            <span>{goal.weeklyHours} giờ học/tuần</span>
            {goal.examDate ? (
              <span>
                Thi ngày {formatExamDate(goal.examDate)}
                {examDays !== null && examDays >= 0 ? ` (còn ${examDays} ngày)` : ""}
              </span>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={styles.card} aria-label="Kết quả theo dạng câu hỏi">
        <h2 className={styles.cardTitle}>Theo từng dạng câu hỏi</h2>
        <TypeRows title="Reading" rows={reading} />
        <TypeRows title="Listening" rows={listening} />
        <p className={styles.muted} style={{ marginTop: 12 }}>
          Mỗi dạng chỉ có vài câu nên hãy xem đây là gợi ý ban đầu; càng luyện nhiều bài, phần phân tích lỗi sai càng chính xác.
        </p>
      </section>

      <div className={styles.actions}>
        {goal ? (
          <Link href="/progress#weekly-plan" className={styles.primary}>
            Xem kế hoạch tuần này
          </Link>
        ) : null}
        <Link href="/progress" className={goal ? styles.secondary : styles.primary}>
          Xem tiến độ
        </Link>
        {onEditGoal ? (
          <button type="button" className={styles.secondary} onClick={onEditGoal}>
            Sửa mục tiêu
          </button>
        ) : null}
        {retakeCopy.available ? (
          <button type="button" className={styles.secondary} onClick={onRetake}>
            {retakeCopy.label}
          </button>
        ) : (
          <span className={styles.retakeLocked} aria-disabled="true">
            {retakeCopy.label}
          </span>
        )}
      </div>
    </div>
  );
}

function TypeRows({ title, rows }: { title: string; rows: PlacementResult["byType"] }) {
  if (!rows.length) return null;
  return (
    <div style={{ marginTop: 16 }}>
      <p className={styles.partName}>{title}</p>
      {rows.map((row) => {
        const value = percent(row.correct, row.total);
        return (
          <div key={`${row.skill}-${row.questionType}`} className={styles.typeRow}>
            <span className={styles.typeName}>{questionTypeLabel(row.questionType)}</span>
            <span className={styles.typeScore}>
              {row.correct}/{row.total}
            </span>
            <span className={styles.meter} role="img" aria-label={`${value}% câu đúng`}>
              <span className={`${styles.meterFill} ${value < 50 ? styles.meterLow : ""}`} style={{ width: `${value}%` }} />
            </span>
            {value < 50 ? (
              <Link href={practiseTypeHref(row.skill, row.questionType)} className={styles.typePractice}>
                Luyện dạng này →
              </Link>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
