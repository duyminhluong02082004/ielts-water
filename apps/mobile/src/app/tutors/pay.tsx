import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Notice } from "../../components/ui";
import { completeTestPayment, formatVnd, paymentErrorText } from "../../lib/tutors";
import { colors, radius, space, type } from "../../lib/theme";

/**
 * PAY-01 on the app — the development stand-in for a payment gateway (the website's /payments/test).
 * It moves no money and says so; the answer reaches the API as the same signed webhook a real gateway
 * would send, and the API refuses it unless the server runs the development provider.
 */
export default function PaymentSimulationScreen() {
  const params = useLocalSearchParams<{ ref?: string; amount?: string }>();
  const reference = params.ref ?? "";
  const amount = Number(params.amount ?? 0);
  const [state, setState] = useState<{ kind: "idle" | "sending" } | { kind: "error"; message: string }>({ kind: "idle" });

  const finish = async (outcome: "PAID" | "FAILED") => {
    setState({ kind: "sending" });
    const result = await completeTestPayment(reference, outcome);
    if (result.ok) router.replace("/tutors/bookings");
    else setState({ kind: "error", message: paymentErrorText(result.failure) });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.tint }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Thanh toán thử nghiệm" }} />
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>🧪 CỔNG THANH TOÁN MÔ PHỎNG — KHÔNG CÓ TIỀN THẬT</Text>
        <Text style={styles.bannerText}>
          Đây là công cụ thay cho cổng thanh toán trong môi trường phát triển. Không trừ tiền, không lưu thẻ hay tài khoản ngân hàng. Mọi đơn từ đây được đánh dấu là thử nghiệm và tách riêng khỏi doanh thu thật.
        </Text>
        {amount > 0 ? <Text style={styles.amount}>{formatVnd(amount)}</Text> : null}
        <Text style={type.small}>Mã giao dịch: {reference || "—"}</Text>
      </View>
      {!reference ? <Notice tone="danger">Thiếu mã giao dịch. Hãy mở lại từ “Buổi học của tôi”.</Notice> : null}
      {state.kind === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
      <Button label="Mô phỏng: thanh toán thành công" onPress={() => finish("PAID")} disabled={!reference} loading={state.kind === "sending"} />
      <Button label="Mô phỏng: thanh toán thất bại" variant="secondary" onPress={() => finish("FAILED")} disabled={!reference || state.kind === "sending"} />
      <Button label="Để sau — quay lại buổi học của tôi" variant="ghost" onPress={() => router.replace("/tutors/bookings")} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  banner: { borderRadius: radius.lg, borderWidth: 2, borderStyle: "dashed", borderColor: "#d97706", backgroundColor: "#fffbeb", padding: space.md, gap: space.sm, alignItems: "center" },
  bannerTitle: { fontSize: 14, fontWeight: "800", color: "#92400e", textAlign: "center" },
  bannerText: { fontSize: 14, lineHeight: 20, color: "#92400e", textAlign: "center" },
  amount: { fontSize: 30, fontWeight: "800", color: colors.text },
});
