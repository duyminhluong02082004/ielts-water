import * as Linking from "expo-linking";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { AuthorAvatar } from "../../components/community";
import { ReportLessonSheet, ReviewSheet, Stars } from "../../components/tutors";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { confirmAction } from "../../lib/confirm";
import { BOOKING_LABELS, cancelBooking, checkoutFor, DISPUTE_STATUS_LABELS, forgetCheckout, formatVnd, lessonTime, myBookings, REPORT_WINDOW_HOURS, type LearnerBooking } from "../../lib/tutors";
import { colors, radius, space, type } from "../../lib/theme";

const UPCOMING = new Set(["CONFIRMED", "PENDING_PAYMENT"]);

/** TUT-02 / TUT-03 / PAY-02 on the app — the learner's lessons: pay a held slot, cancel, review, report a problem. */
export default function MyLessonsScreen() {
  const [rows, setRows] = useState<LearnerBooking[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<LearnerBooking | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Several loads can overlap (first load, poll, coming back to the app); only the newest answer may be applied.
  const loadSeq = useRef(0);
  const apply = useCallback((result: Awaited<ReturnType<typeof myBookings>>) => {
    if (result.ok) {
      setRows(result.data);
      setFailed(false);
      // A lesson that is no longer waiting for payment has no checkout to come back to.
      for (const row of result.data) if (row.status !== "PENDING_PAYMENT") forgetCheckout(row.id);
    } else setFailed(true);
  }, []);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const result = await myBookings();
    if (seq === loadSeq.current) apply(result);
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    const seq = ++loadSeq.current;
    void myBookings().then((result) => {
      if (!cancelled && seq === loadSeq.current) apply(result);
    });
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [apply]);

  // PAY-04: a checkout paid on the provider's own page is confirmed by its webhook; look again every few seconds meanwhile.
  const waiting = rows?.some((row) => row.status === "PENDING_PAYMENT" && row.order) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const poll = setInterval(() => void load(), 5_000);
    return () => clearInterval(poll);
  }, [waiting, load]);

  // MOB-17: payOS opens in the phone's browser and sends the learner back to the website, not to this app.
  // So when the app comes back to the foreground, look at the bookings again right away instead of waiting for the poll.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void load();
    });
    return () => subscription.remove();
  }, [load]);

  const cancel = (booking: LearnerBooking) => {
    const at = Date.now();
    const refunded = booking.status === "CONFIRMED" && new Date(booking.startsAt).getTime() - at >= booking.refundPolicyHours * 3_600_000;
    const message =
      booking.status === "PENDING_PAYMENT"
        ? "Giữ chỗ sẽ được nhả cho người khác."
        : refunded
          ? `Bạn sẽ được hoàn ${booking.order ? formatVnd(booking.order.amountVnd) : "tiền"} đầy đủ.`
          : `Còn chưa đầy ${booking.refundPolicyHours} giờ nên khoản thanh toán sẽ không được hoàn.`;
    confirmAction({ title: booking.status === "PENDING_PAYMENT" ? "Huỷ giữ chỗ này?" : "Huỷ buổi học?", message, confirmLabel: "Huỷ buổi học", cancelLabel: "Giữ lại", destructive: true }, () => {
      void (async () => {
        setCancelling(booking.id);
        const result = await cancelBooking(booking.id);
        setCancelling(null);
        setMessage(result.ok ? (result.data.refundManual ? "Đã huỷ. Khoản chuyển khoản sẽ được quản trị viên hoàn lại thủ công." : result.data.refund === "FULL" ? "Đã huỷ và hoàn tiền." : "Đã huỷ.") : "Chưa huỷ được. Hãy thử lại.");
        await load();
      })();
    });
  };

  const upcoming = rows?.filter((row) => UPCOMING.has(row.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) ?? [];
  const past = rows?.filter((row) => !UPCOMING.has(row.status)) ?? [];
  const policyHours = rows?.[0]?.refundPolicyHours ?? 24;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.tint }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.brand}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <Stack.Screen options={{ title: "Buổi học của tôi" }} />
      {failed && !rows ? <Notice tone="danger">Không tải được buổi học. Kéo xuống để thử lại.</Notice> : null}
      {!rows && !failed ? <Loading /> : null}
      {message ? <Notice tone="success">{message}</Notice> : null}

      {rows && rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={type.heading}>Bạn chưa đặt buổi học nào</Text>
          <Button label="Tìm tutor" onPress={() => router.replace("/tutors")} />
        </View>
      ) : null}

      {upcoming.length ? <Text style={styles.section}>Sắp tới</Text> : null}
      {upcoming.map((booking) => {
        const holdLeft = booking.order ? Math.max(0, Math.round((new Date(booking.order.expiresAt).getTime() - now) / 60_000)) : 0;
        const canPay = booking.status === "PENDING_PAYMENT" && booking.paymentReference && booking.order;
        return (
          <Card key={booking.id}>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <AuthorAvatar author={booking.tutor} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.when}>{lessonTime(booking.startsAt)}</Text>
                <Text style={type.small}>
                  {booking.tutor.displayName} · {booking.status === "PENDING_PAYMENT" && booking.order ? "Chờ xác nhận thanh toán" : BOOKING_LABELS[booking.status]}
                  {booking.order ? ` · ${formatVnd(booking.order.amountVnd)}` : ""}
                  {booking.order?.testMode ? " · 🧪 thử nghiệm" : ""}
                </Text>
                {booking.status === "PENDING_PAYMENT" ? <Text style={type.small}>Giữ chỗ thêm khoảng {holdLeft} phút.</Text> : null}
              </View>
            </View>
            {canPay ? <Text style={type.small}>Nếu bạn vừa thanh toán, đợi một chút – lịch sẽ tự được xác nhận.</Text> : null}
            {booking.status === "PENDING_PAYMENT" ? (
              checkoutFor(booking.id) && holdLeft > 0 ? (
                <Button label="Thanh toán tiếp" onPress={() => void Linking.openURL(checkoutFor(booking.id) as string)} />
              ) : (
                <Text style={type.small}>Không mở lại được trang thanh toán. Hãy đợi xác nhận, hoặc huỷ giữ chỗ và đặt lại.</Text>
              )
            ) : null}
            {booking.status === "CONFIRMED" && new Date(booking.endsAt).getTime() > now ? (
              booking.meetingUrl ? (
                <Button label="Vào buổi học" onPress={() => void Linking.openURL(booking.meetingUrl as string)} />
              ) : (
                <Text style={type.small}>Gia sư chưa gắn link buổi học. Link sẽ hiện ở đây trước giờ học.</Text>
              )
            ) : null}
            <View style={styles.actions}>
              <Button label="Trang tutor" variant="secondary" onPress={() => router.push({ pathname: "/tutors/[profileId]", params: { profileId: booking.tutor.profileId } })} />
              {booking.canDispute ? <Button label="Báo cáo sự cố" variant="secondary" onPress={() => setReporting(booking.id)} /> : null}
              {new Date(booking.startsAt).getTime() > now ? <Button label="Huỷ buổi học" variant="secondary" loading={cancelling === booking.id} onPress={() => cancel(booking)} /> : null}
            </View>
          </Card>
        );
      })}

      {past.length ? <Text style={styles.section}>Đã qua</Text> : null}
      {past.map((booking) => (
        <Card key={booking.id}>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <AuthorAvatar author={booking.tutor} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.when}>{lessonTime(booking.startsAt)}</Text>
              <Text style={type.small}>
                {booking.tutor.displayName} · {BOOKING_LABELS[booking.status]}
                {booking.order?.status === "REFUNDED" ? (booking.order.refundPending ? " · chờ hoàn tiền thủ công" : booking.order.refundDoneAt ? ` · đã hoàn tiền ${new Date(booking.order.refundDoneAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}` : " · đã hoàn tiền") : ""}
              </Text>
            </View>
          </View>
          {booking.dispute ? (
            <Text style={type.small}>
              🛟 Báo cáo sự cố: <Text style={{ fontWeight: "800" }}>{(booking.dispute.status === "REFUNDED" && booking.order?.refundPending ? "Được chấp nhận, chờ hoàn tiền" : DISPUTE_STATUS_LABELS[booking.dispute.status])}</Text>
              {booking.dispute.resolution ? ` — “${booking.dispute.resolution}”` : ""}
            </Text>
          ) : null}
          {booking.review ? (
            <View style={{ gap: 2 }}>
              <Text style={type.small}>Bạn đã đánh giá</Text>
              <Stars value={booking.review.rating} />
              {booking.review.comment ? <Text style={type.body}>“{booking.review.comment}”</Text> : null}
            </View>
          ) : null}
          {booking.canReview || booking.canDispute ? (
            <View style={styles.actions}>
              {booking.canReview ? <Button label="★ Đánh giá" onPress={() => setReviewing(booking)} /> : null}
              {booking.canDispute ? <Button label="Báo cáo sự cố" variant="secondary" onPress={() => setReporting(booking.id)} /> : null}
            </View>
          ) : null}
        </Card>
      ))}

      <Text style={type.small}>
        Huỷ trước {policyHours} giờ được hoàn tiền đầy đủ. Tutor huỷ thì luôn hoàn đủ. Có sự cố trong buổi học (tutor không đến, bị cắt ngắn…)? Báo cáo trong {REPORT_WINDOW_HOURS} giờ sau buổi học — khoản thanh toán cho tutor được giữ tới
        khi xử lý xong.
      </Text>

      {reporting ? (
        <ReportLessonSheet
          bookingId={reporting}
          onClose={() => setReporting(null)}
          onSent={() => {
            setReporting(null);
            setMessage("Đã gửi báo cáo. Đội IELTS Water sẽ xem xét và thông báo cho bạn.");
            void load();
          }}
        />
      ) : null}
      {reviewing ? (
        <ReviewSheet
          bookingId={reviewing.id}
          tutorName={reviewing.tutor.displayName}
          onClose={() => setReviewing(null)}
          onSent={() => {
            setReviewing(null);
            setMessage("Cảm ơn bạn đã đánh giá!");
            void load();
          }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
  section: { fontSize: 12, fontWeight: "800", letterSpacing: 1, color: colors.textFaint, textTransform: "uppercase" },
  when: { fontSize: 16, fontWeight: "800", color: colors.text },
  actions: { gap: space.xs, borderRadius: radius.md },
});
