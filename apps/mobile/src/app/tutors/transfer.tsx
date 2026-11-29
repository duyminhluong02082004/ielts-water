import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Button, Card, Loading, Notice } from "../../components/ui";
import { formatVnd, myBookings, TRIAL_BANNER, type LearnerBooking } from "../../lib/tutors";
import { colors, radius, space, type } from "../../lib/theme";

function Row({ label, value, shown }: { label: string; value: string; shown?: string }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={type.small}>{label}</Text>
        <Text selectable style={styles.value}>
          {shown ?? value}
        </Text>
      </View>
      {/* No clipboard module in the app yet: the system share sheet offers "Copy", and the value is selectable. */}
      <Button label="Chép" variant="secondary" onPress={() => void Share.share({ message: value })} />
    </View>
  );
}

/**
 * PAY-03 on the app — paying a held lesson by bank transfer: the VietQR, the account and the exact
 * content to type, the countdown of the hold, and a poll of the booking until SePay's webhook confirms it.
 */
export default function BankTransferScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [booking, setBooking] = useState<LearnerBooking | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Once the booking is no longer waiting for money (confirmed, expired, cancelled) there is nothing left to ask.
  const waiting = booking === null || booking.status === "PENDING_PAYMENT";

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await myBookings();
      if (cancelled) return;
      if (result.ok) {
        setBooking(result.data.find((row) => row.id === id) ?? null);
        setFailed(false);
      } else setFailed(true);
    };
    void load();
    // The screen keeps asking while the money is on its way: nothing is confirmed until the bank tells the server.
    const poll = waiting ? setInterval(() => void load(), 4000) : null;
    const tick = waiting ? setInterval(() => setNow(Date.now()), 1000) : null;
    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
      if (tick) clearInterval(tick);
    };
  }, [id, waiting]);

  const instruction = booking?.paymentInstruction ?? null;
  const left = instruction ? Math.max(0, new Date(instruction.expiresAt).getTime() - now) : 0;
  const clock = `${String(Math.floor(left / 60_000)).padStart(2, "0")}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}`;
  const confirmed = booking?.status === "CONFIRMED" || booking?.status === "COMPLETED";

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.tint }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Chuyển khoản" }} />
      <View style={styles.trial}>
        <Text style={styles.trialText}>{TRIAL_BANNER}</Text>
      </View>
      {!booking && !failed ? <Loading label="Đang tải thông tin chuyển khoản…" /> : null}
      {failed && !booking ? <Notice tone="danger">Không tải được thông tin. Hãy mở lại từ “Buổi học của tôi”.</Notice> : null}
      {confirmed ? <Notice tone="success">Đã nhận tiền – lịch học đã được xác nhận.</Notice> : null}
      {booking && !confirmed && !instruction ? (
        <Notice tone="danger">{booking.status === "CANCELLED" ? "Đặt chỗ đã bị huỷ." : "Giữ chỗ đã hết hạn."} Nếu bạn đã chuyển tiền, khoản này sẽ được hoàn lại thủ công.</Notice>
      ) : null}
      {instruction && !confirmed ? (
        <Card>
          <Image source={{ uri: instruction.qrUrl }} style={styles.qr} resizeMode="contain" accessibilityLabel="Mã QR chuyển khoản" />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={type.small}>Ngân hàng</Text>
              <Text style={styles.value}>{instruction.bankCode}</Text>
            </View>
          </View>
          <Row label="Số tài khoản" value={instruction.accountNumber} />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={type.small}>Chủ tài khoản</Text>
              <Text selectable style={styles.value}>
                {instruction.accountName}
              </Text>
            </View>
          </View>
          <Row label="Số tiền" value={String(instruction.amountVnd)} shown={formatVnd(instruction.amountVnd)} />
          <Row label="Nội dung chuyển khoản" value={instruction.transferContent} />
          <Text style={type.small}>Quét mã QR bằng app ngân hàng (hoặc nhập tay) và chuyển đúng số tiền, đúng nội dung. Sai số tiền hoặc sai nội dung thì lịch học không được xác nhận tự động.</Text>
          <View style={styles.wait}>
            <Text style={styles.waitText}>Chờ chuyển khoản · còn {clock}</Text>
          </View>
        </Card>
      ) : null}
      <Button label="Buổi học của tôi" variant={confirmed ? "primary" : "ghost"} onPress={() => router.replace("/tutors/bookings")} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  trial: { borderRadius: radius.md, borderWidth: 1, borderColor: "#fcd34d", backgroundColor: "#fffbeb", padding: space.sm },
  trialText: { fontSize: 13, lineHeight: 19, fontWeight: "800", color: "#92400e" },
  qr: { width: "100%", maxWidth: 260, aspectRatio: 1, alignSelf: "center", backgroundColor: "#fff", borderRadius: radius.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: space.sm },
  value: { fontSize: 16, fontWeight: "800", color: colors.text },
  wait: { borderRadius: radius.md, backgroundColor: "#fef3c7", padding: space.sm, alignItems: "center" },
  waitText: { fontSize: 15, fontWeight: "800", color: "#92400e" },
});
