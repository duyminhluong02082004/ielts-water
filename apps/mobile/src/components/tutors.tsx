import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { reportErrorText, reportLesson, reviewErrorText, reviewLesson, DISPUTE_REASON_LABELS, SKILL_LABELS, type DisputeReason, type TutorCard } from "../lib/tutors";
import { colors, radius, space, type } from "../lib/theme";
import { Button, Notice } from "./ui";

/**
 * What the badges may say: reviewed by the team, identity checked (and whether that check was the
 * development simulation), the band, the skills. Never more than the server vouches for.
 */
export function TutorBadges({ tutor, showSkills = true }: { tutor: Pick<TutorCard, "identityVerified" | "identityTestData" | "ieltsOverall" | "specialties">; showSkills?: boolean }) {
  return (
    <View style={styles.badges}>
      <Badge tone="good" text="✓ Đã kiểm duyệt · phỏng vấn trực tiếp" />
      {tutor.identityVerified ? tutor.identityTestData ? <Badge tone="test" text="🧪 Xác minh thử nghiệm" /> : <Badge tone="good" text="🪪 Đã xác minh eKYC" /> : null}
      {tutor.ieltsOverall !== null ? <Badge tone="band" text={`IELTS ${tutor.ieltsOverall.toFixed(1)}`} /> : null}
      {showSkills ? tutor.specialties.map((skill) => <Badge key={skill} tone="skill" text={SKILL_LABELS[skill]} />) : null}
    </View>
  );
}

const TONES = {
  good: [colors.successSoft, colors.success],
  test: ["#fef3c7", "#92400e"],
  band: [colors.brandSoft, colors.brandInk],
  skill: ["#f1f5f9", "#334155"],
} as const;

function Badge({ tone, text }: { tone: keyof typeof TONES; text: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: TONES[tone][0] }]}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: TONES[tone][1] }}>{text}</Text>
    </View>
  );
}

/** "★ 4.8 (12)" — or "Chưa có đánh giá" before the first review, so a new tutor is not shown as badly rated. */
export function RatingSummary({ rating }: { rating: TutorCard["rating"] }) {
  if (!rating) return <Text style={type.small}>Chưa có đánh giá</Text>;
  return (
    <Text accessibilityLabel={`${rating.average.toFixed(1)} trên 5 sao, ${rating.count} đánh giá`} style={{ fontSize: 14, fontWeight: "800", color: "#b45309" }}>
      ★ {rating.average.toFixed(1)} <Text style={type.small}>({rating.count})</Text>
    </Text>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <Text accessibilityLabel={`${value} trên 5 sao`} style={{ fontSize: size, letterSpacing: 1 }}>
      <Text style={{ color: "#f59e0b" }}>{"★".repeat(value)}</Text>
      <Text style={{ color: "#cbd5e1" }}>{"★".repeat(Math.max(0, 5 - value))}</Text>
    </Text>
  );
}

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm }}>
              {children}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const WORDS = ["", "Chưa tốt", "Tạm được", "Ổn", "Tốt", "Tuyệt vời"];

/** TUT-03 — the learner of a lesson that took place rates the tutor, once. */
export function ReviewSheet({ bookingId, tutorName, onClose, onSent }: { bookingId: string; tutorName: string; onClose: () => void; onSent: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    if (!rating) return;
    setState({ kind: "sending" });
    const result = await reviewLesson(bookingId, rating, comment.trim() || undefined);
    if (result.ok) onSent();
    else setState({ kind: "error", message: reviewErrorText(result.failure) });
  };

  return (
    <Sheet visible onClose={onClose}>
      <Text style={type.heading}>Buổi học với {tutorName} thế nào?</Text>
      <Text style={type.small}>Đánh giá của bạn hiện công khai trên trang tutor và giúp học viên khác chọn đúng người.</Text>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Số sao">
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable key={star} accessibilityRole="radio" accessibilityState={{ checked: rating === star }} accessibilityLabel={`${star} sao`} hitSlop={4} onPress={() => setRating(star)}>
            <Text style={{ fontSize: 40, color: star <= rating ? "#f59e0b" : "#cbd5e1" }}>★</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[type.small, { textAlign: "center", minHeight: 18 }]}>{WORDS[rating]}</Text>
      <TextInput
        multiline
        maxLength={1000}
        value={comment}
        onChangeText={setComment}
        placeholder="Điều bạn thích, hoặc điều tutor có thể làm tốt hơn (không bắt buộc)"
        placeholderTextColor={colors.textFaint}
        accessibilityLabel="Nhận xét"
        style={styles.textarea}
      />
      {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
      <Button label="Gửi đánh giá" onPress={send} disabled={!rating} loading={state.kind === "sending"} />
      <Button label="Để sau" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

const REASONS = Object.keys(DISPUTE_REASON_LABELS) as DisputeReason[];

/** PAY-02 — a learner reports a problem with a paid lesson; the tutor's payment stays held until an admin decides. */
export function ReportLessonSheet({ bookingId, onClose, onSent }: { bookingId: string; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [details, setDetails] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const send = async () => {
    if (!reason) return;
    setState({ kind: "sending" });
    const result = await reportLesson(bookingId, reason, details.trim() || undefined);
    if (result.ok) onSent();
    else setState({ kind: "error", message: reportErrorText(result.failure) });
  };

  return (
    <Sheet visible onClose={onClose}>
      <Text style={type.heading}>Báo cáo sự cố với buổi học</Text>
      <Text style={type.small}>Khoản thanh toán cho tutor được giữ lại tới khi đội IELTS Water xem xét. Nếu báo cáo đúng, bạn được hoàn tiền đầy đủ.</Text>
      {REASONS.map((value) => (
        <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: reason === value }} onPress={() => setReason(value)} style={[styles.reason, reason === value && { backgroundColor: colors.brandSoft }]}>
          <View style={[styles.radio, reason === value && { borderColor: colors.brand, backgroundColor: colors.brand }]} />
          <Text style={{ fontSize: 15, color: colors.text }}>{DISPUTE_REASON_LABELS[value]}</Text>
        </Pressable>
      ))}
      <TextInput
        multiline
        maxLength={1000}
        value={details}
        onChangeText={setDetails}
        placeholder="Mô tả chuyện gì đã xảy ra (không bắt buộc)"
        placeholderTextColor={colors.textFaint}
        accessibilityLabel="Mô tả"
        style={styles.textarea}
      />
      {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
      <Button label="Gửi báo cáo" onPress={send} disabled={!reason} loading={state.kind === "sending"} />
      <Button label="Huỷ" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, paddingBottom: space.xl, maxHeight: "90%" },
  textarea: { minHeight: 84, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: "top" },
  reason: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 10, paddingHorizontal: space.sm, borderRadius: radius.md },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.textFaint },
});
