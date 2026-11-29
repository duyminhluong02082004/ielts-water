import * as Linking from "expo-linking";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AuthorAvatar, Chip } from "../../components/community";
import { RatingSummary, Stars, TutorBadges } from "../../components/tutors";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { useAccount } from "../../lib/account";
import {
  bookingErrorText,
  bookSlot,
  dayKey,
  dayLabel,
  formatVnd,
  getSlots,
  getTutor,
  paymentReferenceOf,
  SKILL_LABELS,
  timeLabel,
  TRIAL_BANNER,
  tutorReviews,
  type OpenSlots,
  type TutorCard,
  type TutorReviews,
} from "../../lib/tutors";
import { colors, radius, space, type } from "../../lib/theme";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; tutor: TutorCard & { bio: string } };

/** TUT-01 / TUT-02 on the app — a tutor's page: facts, booking in the viewer's time zone, and reviews. */
export default function TutorProfileScreen() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reviews, setReviews] = useState<TutorReviews | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getTutor(profileId).then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ kind: "ready", tutor: result.data });
      else setState(result.failure.kind === "http" && result.failure.status === 404 ? { kind: "missing" } : { kind: "error" });
    });
    void tutorReviews(profileId).then((result) => {
      if (!cancelled && result.ok) setReviews(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const tutor = state.kind === "ready" ? state.tutor : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.tint }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tutor?.tutor.displayName ?? "Tutor" }} />
      {state.kind === "loading" ? <Loading /> : null}
      {state.kind === "missing" ? <Notice>Không tìm thấy tutor này, hoặc hồ sơ đang tạm ẩn.</Notice> : null}
      {state.kind === "error" ? <Notice tone="danger">Không tải được hồ sơ. Hãy thử lại.</Notice> : null}
      {tutor ? (
        <>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <AuthorAvatar author={tutor.tutor} size={72} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.title}>{tutor.tutor.displayName}</Text>
                <RatingSummary rating={tutor.rating} />
                {tutor.hourlyRateVnd ? (
                  <Text style={type.small}>
                    <Text style={styles.rate}>{formatVnd(tutor.hourlyRateVnd)}</Text>/giờ
                  </Text>
                ) : null}
              </View>
            </View>
            <Text style={styles.headline}>{tutor.headline}</Text>
            <TutorBadges tutor={tutor} showSkills={false} />
          </Card>

          <BookingPanel profileId={tutor.id} tutorUserId={tutor.tutor.id} />

          <Card>
            <Text style={type.eyebrow}>Giới thiệu</Text>
            <Text style={styles.bio}>{tutor.bio}</Text>
            <View style={styles.facts}>
              <Fact value={tutor.ieltsOverall?.toFixed(1) ?? "—"} label="IELTS overall (đã kiểm tra)" />
              <Fact value={String(tutor.teachingYears)} label="Năm kinh nghiệm" />
              <Fact value={tutor.specialties.map((skill) => SKILL_LABELS[skill]).join(", ") || "—"} label="Kỹ năng dạy" />
              <Fact value={tutor.languages.join(", ") || "Tiếng Việt"} label="Ngôn ngữ" />
            </View>
            {tutor.identityTestData ? <Text style={type.small}>🧪 Phần xác minh eKYC của hồ sơ này dùng công cụ mô phỏng của môi trường phát triển — không phải xác minh thật.</Text> : null}
          </Card>

          <Card>
            <Text style={type.eyebrow}>Đánh giá từ học viên</Text>
            {reviews && reviews.count > 0 && reviews.average !== null ? (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                  <Text style={styles.average}>{reviews.average.toFixed(1)}</Text>
                  <Stars value={Math.round(reviews.average)} size={20} />
                  <Text style={type.small}>{reviews.count} đánh giá</Text>
                </View>
                {reviews.items.map((review) => (
                  <View key={review.id} style={styles.review}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
                      <AuthorAvatar author={review.learner} size={26} />
                      <Text style={{ fontWeight: "700", color: colors.text, flexShrink: 1 }} numberOfLines={1}>
                        {review.learner.displayName}
                      </Text>
                      <Stars value={review.rating} size={13} />
                    </View>
                    <Text style={type.small}>{new Date(review.createdAt).toLocaleDateString("vi-VN")}</Text>
                    {review.comment ? <Text style={type.body}>{review.comment}</Text> : null}
                  </View>
                ))}
              </>
            ) : (
              <Text style={type.body}>Chưa có đánh giá. Chỉ học viên đã học xong một buổi mới đánh giá được — nên mọi đánh giá ở đây đều từ buổi học thật.</Text>
            )}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factValue}>{value}</Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

/**
 * The open hours of an approved tutor, by day, in the viewer's time; picking one holds it while the
 * learner pays. The price shown is the server's; the hold and the payment happen there too.
 */
function BookingPanel({ profileId, tutorUserId }: { profileId: string; tutorUserId: string }) {
  const { state: account } = useAccount();
  const [open, setOpen] = useState<OpenSlots | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  useEffect(() => {
    let cancelled = false;
    void getSlots(profileId).then((result) => {
      if (cancelled) return;
      if (result.ok) setOpen(result.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const days = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const slot of open?.slots ?? []) groups.set(dayKey(slot.startsAt), [...(groups.get(dayKey(slot.startsAt)) ?? []), slot.startsAt]);
    return [...groups.entries()];
  }, [open]);
  const activeDay = day ?? days[0]?.[0] ?? null;
  if (account.status === "signed-in" && account.account.id === tutorUserId) return null;

  const confirm = async () => {
    if (!picked) return;
    setState({ kind: "sending" });
    const result = await bookSlot(profileId, picked, note.trim() || undefined);
    if (result.ok) {
      setState({ kind: "idle" });
      // A bank transfer (PAY-03) has no gateway page: the app shows the QR itself.
      if (result.data.instruction) {
        router.replace({ pathname: "/tutors/transfer", params: { id: result.data.bookingId } });
        return;
      }
      const redirectUrl = result.data.redirectUrl;
      const reference = redirectUrl ? paymentReferenceOf(redirectUrl) : null;
      // The simulated gateway is a screen of the app; a real gateway is a page the browser opens.
      if (result.data.testMode && reference) router.replace({ pathname: "/tutors/pay", params: { ref: reference, amount: String(result.data.amountVnd) } });
      else if (redirectUrl) {
        // A real gateway (payOS) is a page the browser opens; the lesson is confirmed by its webhook, so wait for that on My lessons.
        void Linking.openURL(redirectUrl);
        router.replace("/tutors/bookings");
      }
      return;
    }
    setState({ kind: "error", message: bookingErrorText(result.failure) });
    if (result.failure.kind === "http" && (result.failure.code === "SLOT_TAKEN" || result.failure.code === "SLOT_UNAVAILABLE")) {
      setPicked(null);
      const refreshed = await getSlots(profileId);
      if (refreshed.ok) setOpen(refreshed.data);
    }
  };

  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={type.eyebrow}>Đặt lịch học</Text>
        {open?.hourlyRateVnd ? (
          <Text style={type.small}>
            <Text style={styles.rate}>{formatVnd(open.hourlyRateVnd)}</Text> / buổi
          </Text>
        ) : null}
      </View>
      {!open && !failed ? <Loading label="Đang tải lịch trống…" /> : null}
      {failed ? <Notice tone="danger">Chưa tải được lịch trống.</Notice> : null}
      {open && !open.paymentsAvailable ? <Notice>Thanh toán trực tuyến chưa sẵn sàng — bạn sẽ đặt được lịch khi IELTS Water mở cổng thanh toán.</Notice> : null}
      {open && open.paymentsAvailable && days.length === 0 ? <Text style={type.body}>Tutor chưa mở giờ dạy trong 2 tuần tới.</Text> : null}
      {open && open.paymentsAvailable && days.length > 0 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {days.map(([key, slots]) => (
              <Chip
                key={key}
                label={`${dayLabel(slots[0])} · ${slots.length}`}
                active={activeDay === key}
                onPress={() => {
                  setDay(key);
                  setPicked(null);
                }}
              />
            ))}
          </ScrollView>
          <View style={styles.timeGrid}>
            {(days.find(([key]) => key === activeDay)?.[1] ?? []).map((startsAt) => (
              <Chip key={startsAt} label={timeLabel(startsAt)} active={picked === startsAt} onPress={() => setPicked(startsAt)} />
            ))}
          </View>
          <Text style={type.small}>Giờ hiển thị theo múi giờ của bạn.</Text>
          {picked ? (
            <View style={{ gap: space.sm }}>
              <Text style={{ fontWeight: "800", color: colors.text }}>
                {dayLabel(picked)} · {timeLabel(picked)}
                {open.hourlyRateVnd ? ` — ${formatVnd(open.hourlyRateVnd)}` : ""}
              </Text>
              <TextInput
                multiline
                maxLength={500}
                value={note}
                onChangeText={setNote}
                placeholder="Bạn muốn tập trung vào gì? (không bắt buộc)"
                placeholderTextColor={colors.textFaint}
                accessibilityLabel="Ghi chú cho tutor"
                style={styles.textarea}
              />
              {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
              <Button label="Giữ chỗ và thanh toán" onPress={confirm} loading={state.kind === "sending"} />
              <Text style={type.small}>
                Giờ học được giữ cho bạn trong 15 phút để thanh toán. Huỷ trước 24 giờ được hoàn tiền đầy đủ.
                {open.testMode ? " 🧪 Môi trường phát triển: thanh toán là mô phỏng, không có tiền thật." : ""}
                {!open.testMode && open.paymentsAvailable ? (open.paymentProvider === "sepay" ? ` ${TRIAL_BANNER}.` : " Thanh toán thử nghiệm bằng tiền thật – chỉ dùng cho mục đích demo.") : ""}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
      {state.kind === "error" && !picked ? <Notice tone="danger">{state.message}</Notice> : null}
      <Button label="Buổi học của tôi" variant="ghost" onPress={() => router.push("/tutors/bookings")} />
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  headline: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  rate: { fontSize: 16, fontWeight: "800", color: colors.brandInk },
  bio: { fontSize: 15, lineHeight: 23, color: "#334155" },
  facts: { gap: space.sm },
  fact: { gap: 1 },
  factValue: { fontSize: 18, fontWeight: "800", color: colors.text },
  average: { fontSize: 28, fontWeight: "800", color: colors.text },
  review: { gap: 4, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  timeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  textarea: { minHeight: 72, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: "top" },
});
