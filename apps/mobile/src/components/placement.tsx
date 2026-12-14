import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { saveGoal } from "../lib/learner";
import {
  RETAKE_CAVEAT,
  TARGET_BAND_OPTIONS,
  daysUntil,
  examDateInputOf,
  formatBand,
  formatDate,
  formatExamDate,
  gapMessage,
  goalErrorsFromServer,
  localToday,
  maskDateInput,
  percent,
  practiseTypeRoute,
  questionTypeLabel,
  resultComparisonRows,
  retakeLine,
  validateGoalInput,
  type Goal,
  type GoalFieldErrors,
  type PlacementReadingQuestion,
  type PlacementResult,
  type PlacementRetake,
} from "../lib/learnerRules";
import { colors, radius, space, type } from "../lib/theme";
import { Button, Card, Eyebrow, Field, Notice } from "./ui";

/** Step 1: target band (tap one), exam date (optional, dd/mm/yyyy) and weekly study hours. */
export function GoalForm({ initial, onSaved, submitLabel = "Tiếp tục" }: { initial: Goal | null; onSaved: (goal: Goal) => void; submitLabel?: string }) {
  const [band, setBand] = useState<number | null>(initial?.targetBand ?? null);
  const [dateText, setDateText] = useState(examDateInputOf(initial?.examDate));
  const [hoursText, setHoursText] = useState(initial ? String(initial.weeklyHours) : "");
  const [errors, setErrors] = useState<GoalFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (saving) return;
    const checked = validateGoalInput({ targetBand: band, examDateText: dateText, weeklyHoursText: hoursText });
    setFormError(null);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    const result = await saveGoal(checked.value);
    setSaving(false);
    if (result.ok) {
      onSaved(result.data);
      return;
    }
    const failure = result.failure;
    if (failure.kind === "http" && failure.code === "VALIDATION_FAILED") {
      const fromServer = goalErrorsFromServer(failure.fields);
      if (Object.keys(fromServer).length) {
        setErrors(fromServer);
        return;
      }
    }
    setFormError(failure.kind === "http" && failure.status === 401 ? "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại." : "Chưa lưu được mục tiêu. Hãy kiểm tra kết nối và thử lại.");
  }

  return (
    <Card>
      <Text style={type.heading}>Mục tiêu của bạn</Text>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Band IELTS mục tiêu</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {TARGET_BAND_OPTIONS.map((option) => {
            const selected = band === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`Band ${formatBand(option)}`}
                onPress={() => setBand(option)}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, selected && { color: "#fff" }]}>{formatBand(option)}</Text>
              </Pressable>
            );
          })}
        </View>
        {errors.targetBand ? <Text style={styles.error}>{errors.targetBand}</Text> : null}
      </View>

      <View style={{ gap: 4 }}>
        <Field
          label="Ngày thi dự kiến (dd/mm/yyyy)"
          value={dateText}
          onChangeText={(text) => setDateText(maskDateInput(text))}
          keyboardType="number-pad"
          maxLength={10}
          placeholder="dd/mm/yyyy"
          error={errors.examDate}
        />
        <Text style={type.small}>Không bắt buộc — chưa có lịch thi thì bỏ trống.</Text>
        {dateText ? (
          <Pressable accessibilityRole="button" onPress={() => setDateText("")} hitSlop={8} style={{ alignSelf: "flex-start", minHeight: 36, justifyContent: "center" }}>
            <Text style={styles.link}>Xoá ngày thi</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: 4 }}>
        <Field
          label="Số giờ học mỗi tuần"
          value={hoursText}
          onChangeText={(text) => setHoursText(text.replace(/\D/g, "").slice(0, 2))}
          keyboardType="number-pad"
          maxLength={2}
          error={errors.weeklyHours}
        />
        <Text style={type.small}>Số giờ bạn thực sự có thể dành cho IELTS (1–40).</Text>
      </View>

      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Button label={saving ? "Đang lưu…" : submitLabel} onPress={() => void submit()} loading={saving} />
    </Card>
  );
}

/** A Reading question of the entry test: tap an option, or type the answer. */
export function PlacementReadingQuestionField({ question, value, onChange }: { question: PlacementReadingQuestion; value: string; onChange: (value: string) => void }) {
  return (
    <Card>
      <View style={styles.questionHead}>
        <Text style={styles.number}>{question.questionNumber}</Text>
        <Text style={[type.body, { flex: 1, color: colors.text }]}>{question.questionText}</Text>
      </View>
      {question.options.length ? (
        <View style={{ gap: 8 }} accessibilityRole="radiogroup">
          {question.options.map((option) => {
            const selected = value === option;
            return (
              <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => onChange(option)} style={[styles.choice, selected && styles.choiceSelected]}>
                <Text style={[styles.choiceText, selected && { fontWeight: "700", color: colors.brandInk }]}>{option}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Field
          label={`Câu trả lời câu ${question.questionNumber}`}
          value={value}
          onChangeText={onChange}
          placeholder="Nhập câu trả lời"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={200}
        />
      )}
    </Card>
  );
}

/** The baseline: estimated bands, the change since last time, the distance to the goal and how each question type went. */
export function PlacementResultView({
  result,
  goal,
  previous,
  retake,
  onRetake,
  onEditGoal,
}: {
  result: PlacementResult;
  goal: Goal | null;
  previous: PlacementResult | null;
  retake: PlacementRetake;
  onRetake: () => void;
  onEditGoal: () => void;
}) {
  const reading = result.byType.filter((row) => row.skill === "READING");
  const listening = result.byType.filter((row) => row.skill === "LISTENING");
  const examDays = goal?.examDate ? daysUntil(goal.examDate, localToday()) : null;
  const retakeCopy = retakeLine(retake);

  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Kết quả kiểm tra đầu vào</Eyebrow>
        <Text style={type.title}>Trình độ hiện tại của bạn (ước tính)</Text>
      </View>

      <Card tone="brand">
        <View style={styles.bands}>
          <BandBox value={formatBand(result.reading.band)} label="Reading" sub={`${result.reading.correct}/${result.reading.total} câu đúng`} />
          <BandBox value={formatBand(result.listening.band)} label="Listening" sub={`${result.listening.correct}/${result.listening.total} câu đúng`} />
          <BandBox value={formatBand(result.overallBand)} label="Tổng (ước tính)" sub="trung bình 2 kỹ năng" strong />
        </View>
        <Text style={type.small}>
          Đây là band ước tính từ một bài ngắn ({result.reading.total} câu Reading, {result.listening.total} câu Listening), quy đổi theo thang điểm IELTS. Nó cho bạn điểm xuất phát, không phải kết quả thi thật — Writing và Speaking chưa được tính.
        </Text>
      </Card>

      {previous ? (
        <Card>
          <Text style={type.heading}>So với lần trước ({formatDate(previous.takenAt)})</Text>
          <View style={styles.compareHead}>
            <Text style={[styles.compareCell, { flex: 1.4, textAlign: "left" }]}>Kỹ năng</Text>
            <Text style={styles.compareCell}>Lần trước</Text>
            <Text style={styles.compareCell}>Lần này</Text>
            <Text style={styles.compareCell}>Thay đổi</Text>
          </View>
          {resultComparisonRows(previous, result).map((row) => (
            <View key={row.label} style={styles.compareRow}>
              <Text style={[styles.compareCell, { flex: 1.4, textAlign: "left", fontWeight: "700", color: colors.text }]}>{row.label}</Text>
              <Text style={styles.compareCell}>{row.from}</Text>
              <Text style={styles.compareCell}>{row.to}</Text>
              <Text style={[styles.compareCell, { fontWeight: "800", color: row.delta.startsWith("+") ? colors.success : row.delta.startsWith("-") ? colors.danger : colors.textMuted }]}>{row.delta}</Text>
            </View>
          ))}
          <Text style={type.small}>{RETAKE_CAVEAT}</Text>
        </Card>
      ) : null}

      {goal ? (
        <Card>
          <Text style={type.heading}>Khoảng cách tới mục tiêu</Text>
          <Text style={type.body}>{gapMessage(goal.targetBand, result.overallBand)}</Text>
          <View style={styles.goalStrip}>
            <Text style={styles.goalChip}>Mục tiêu: {formatBand(goal.targetBand)}</Text>
            <Text style={styles.goalChip}>{goal.weeklyHours} giờ học/tuần</Text>
            {goal.examDate ? (
              <Text style={styles.goalChip}>
                Thi ngày {formatExamDate(goal.examDate)}
                {examDays !== null && examDays >= 0 ? ` (còn ${examDays} ngày)` : ""}
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={type.heading}>Theo từng dạng câu hỏi</Text>
        <TypeRows title="Reading" rows={reading} />
        <TypeRows title="Listening" rows={listening} />
        <Text style={type.small}>Mỗi dạng chỉ có vài câu nên hãy xem đây là gợi ý ban đầu; càng luyện nhiều bài, phần phân tích lỗi sai càng chính xác.</Text>
      </Card>

      <View style={{ gap: space.sm }}>
        <Button label={goal ? "Xem kế hoạch tuần này" : "Xem tiến độ"} onPress={() => router.replace("/progress")} />
        <Button label="Sửa mục tiêu" variant="secondary" onPress={onEditGoal} />
        {retakeCopy.available ? (
          <Button label={retakeCopy.label} variant="secondary" onPress={onRetake} />
        ) : (
          <Text style={[type.small, { textAlign: "center" }]} accessibilityState={{ disabled: true }}>
            {retakeCopy.label}
          </Text>
        )}
      </View>
    </View>
  );
}

function BandBox({ value, label, sub, strong = false }: { value: string; label: string; sub: string; strong?: boolean }) {
  return (
    <View style={[styles.bandBox, strong && styles.bandBoxStrong]}>
      <Text style={[styles.bandValue, strong && { color: "#fff" }]}>{value}</Text>
      <Text style={[styles.bandLabel, strong && { color: "#fff" }]}>{label}</Text>
      <Text style={[styles.bandSub, strong && { color: "#e0f7ff" }]}>{sub}</Text>
    </View>
  );
}

function TypeRows({ title, rows }: { title: string; rows: PlacementResult["byType"] }) {
  if (!rows.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.groupTitle}>{title}</Text>
      {rows.map((row) => {
        const value = percent(row.correct, row.total);
        return (
          <View key={`${row.skill}-${row.questionType}`} style={{ gap: 4 }}>
            <View style={styles.typeRow}>
              <Text style={styles.typeName} numberOfLines={2}>
                {questionTypeLabel(row.questionType)}
              </Text>
              <View style={styles.meter} accessibilityRole="progressbar" accessibilityLabel={`${value}% câu đúng`}>
                <View style={[styles.meterFill, { width: `${value}%` }, value < 50 && { backgroundColor: colors.fire }]} />
              </View>
              <Text style={styles.typeScore}>
                {row.correct}/{row.total}
              </Text>
            </View>
            {value < 50 ? (
              <Pressable accessibilityRole="link" onPress={() => router.push(practiseTypeRoute(row.skill))} hitSlop={6} style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
                <Text style={styles.link}>Luyện dạng này →</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  error: { fontSize: 13, color: colors.danger },
  link: { fontSize: 14, fontWeight: "700", color: colors.brandStrong },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minWidth: 56, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 16, fontWeight: "700", color: colors.textMuted },
  questionHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  number: { minWidth: 28, fontSize: 16, fontWeight: "800", color: colors.brandStrong },
  choice: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" },
  choiceSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  choiceText: { fontSize: 15, lineHeight: 21, color: colors.text },
  bands: { flexDirection: "row", gap: space.sm },
  bandBox: { flex: 1, alignItems: "center", gap: 2, paddingVertical: space.sm, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brandSoftBorder },
  bandBoxStrong: { backgroundColor: colors.brand, borderColor: colors.brand },
  bandValue: { fontSize: 28, fontWeight: "800", color: colors.brandInk },
  bandLabel: { fontSize: 13, fontWeight: "800", color: colors.text, textAlign: "center" },
  bandSub: { fontSize: 11, color: colors.textFaint, textAlign: "center" },
  compareHead: { flexDirection: "row", gap: 4, paddingTop: 4 },
  compareRow: { flexDirection: "row", gap: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  compareCell: { flex: 1, textAlign: "center", fontSize: 13, color: colors.textMuted },
  goalStrip: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  goalChip: { fontSize: 13, fontWeight: "700", color: colors.brandInk, backgroundColor: colors.brandSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" },
  groupTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, color: colors.navy, textTransform: "uppercase", marginTop: 6 },
  typeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  typeName: { flex: 1.3, fontSize: 13, color: colors.text },
  meter: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" },
  meterFill: { height: 8, backgroundColor: colors.brand },
  typeScore: { width: 40, textAlign: "right", fontSize: 13, fontWeight: "700", color: colors.text },
});
