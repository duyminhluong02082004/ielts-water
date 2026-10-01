import { Link, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import { CodeField, useCooldown } from "../../components/CodeField";
import { Owl } from "../../components/Owl";
import { Button, Card, Notice, Screen } from "../../components/ui";
import { RESEND_COOLDOWN_SECONDS, useAccount } from "../../lib/account";
import { api } from "../../lib/api";
import { colors, space, type } from "../../lib/theme";

/**
 * ACC-09 — confirm the email with the 6-digit code that was emailed; doing so
 * signs in, and the (auth) layout then leaves for the app by itself. Opened
 * right after registering, or after signing in to an unconfirmed account.
 */
export default function VerifyEmailScreen() {
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const { verifyEmail } = useAccount();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A code was just sent, so resending starts cooling down.
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);

  async function submit() {
    if (busy || code.length !== 6 || !email) return;
    setBusy(true);
    setError(null);
    const failure = await verifyEmail(email, code);
    setBusy(false);
    if (failure) setError(failure);
  }

  async function resend() {
    if (cooldown.left > 0 || !email) return;
    setError(null);
    const result = await api("/auth/email-verification/resend-code", { body: { email } });
    if (!result.ok) {
      setError(result.failure.kind === "network" ? "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại." : "Không gửi lại được lúc này.");
      return;
    }
    setCode("");
    setNotice("Đã gửi mã mới. Mã cũ không còn dùng được.");
    cooldown.restart(RESEND_COOLDOWN_SECONDS);
  }

  if (!email) {
    return (
      <Screen edges={["top", "bottom"]}>
        <Notice>Đăng nhập để nhận mã xác thực gửi tới email của bạn.</Notice>
        <Link href="/login" style={styles.link}>
          Đăng nhập
        </Link>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["top", "bottom"]}>
        <View style={styles.hero}>
          <Owl size={84} pose="happy" />
          <Text style={type.title}>Nhập mã xác thực</Text>
          <Text style={[type.body, { textAlign: "center" }]}>
            Chúng tôi đã gửi một mã gồm 6 chữ số tới <Text style={styles.email}>{email}</Text>. Mã có hiệu lực trong 10 phút.
          </Text>
        </View>
        <Card>
          <CodeField value={code} onChange={setCode} onComplete={() => void submit()} />
          <Text style={type.small}>Không thấy email? Kiểm tra cả mục Spam/Quảng cáo.</Text>
          {notice ? <Notice tone="success">{notice}</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button label="Xác thực và vào học" onPress={() => void submit()} loading={busy} disabled={code.length !== 6} />
          <Button
            label={cooldown.left > 0 ? `Gửi lại mã sau ${cooldown.left} giây` : "Gửi lại mã"}
            variant="ghost"
            onPress={() => void resend()}
            disabled={cooldown.left > 0}
          />
        </Card>
        <Link href="/login" style={[styles.link, { textAlign: "center" }]}>
          Quay lại đăng nhập
        </Link>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: space.sm, paddingTop: space.lg },
  email: { fontWeight: "700", color: colors.text },
  link: { color: colors.brandStrong, fontWeight: "700" },
});
