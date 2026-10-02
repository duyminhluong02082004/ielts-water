import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import { CodeField, useCooldown } from "../../components/CodeField";
import { Owl } from "../../components/Owl";
import { Button, Card, Field, Notice, Screen } from "../../components/ui";
import { authErrorMessage, PASSWORD_MIN_LENGTH, RESEND_COOLDOWN_SECONDS } from "../../lib/account";
import { api } from "../../lib/api";
import { colors, space, type } from "../../lib/theme";

/**
 * ACC-05/ACC-09 — forgot password in two steps: the email, then the emailed
 * 6-digit code plus a new password. The server answers the same whether or
 * not the email has an account, so step two looks the same either way.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cooldown = useCooldown(0);

  async function sendCode(): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await api("/auth/password-reset/request", { body: { email: email.trim() } });
    setBusy(false);
    if (!result.ok) {
      setError(authErrorMessage(result.failure));
      return false;
    }
    cooldown.restart(RESEND_COOLDOWN_SECONDS);
    return true;
  }

  async function request() {
    if (busy || !email.trim()) {
      if (!email.trim()) setError("Hãy nhập email tài khoản.");
      return;
    }
    if (await sendCode()) setStep("code");
  }

  async function confirm() {
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const result = await api("/auth/password-reset/confirm", { body: { email: email.trim(), code, newPassword } });
    setBusy(false);
    if (!result.ok) {
      setError(authErrorMessage(result.failure));
      return;
    }
    router.replace({ pathname: "/login", params: { reset: "1" } });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["top", "bottom"]}>
        <View style={styles.hero}>
          <Owl size={84} pose="idle" />
          <Text style={type.title}>Quên mật khẩu</Text>
        </View>

        {step === "email" ? (
          <Card>
            <Text style={type.body}>Nhập email tài khoản. Nếu email này có tài khoản, chúng tôi sẽ gửi một mã gồm 6 chữ số để đặt lại mật khẩu.</Text>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              onSubmitEditing={() => void request()}
            />
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button label="Gửi mã đặt lại mật khẩu" onPress={() => void request()} loading={busy} />
          </Card>
        ) : (
          <Card>
            <Text style={type.body}>
              Nếu <Text style={styles.email}>{email.trim()}</Text> có tài khoản, một mã gồm 6 chữ số vừa được gửi tới đó. Mã có hiệu lực trong 10 phút.
              Không thấy email? Kiểm tra cả mục Spam/Quảng cáo.
            </Text>
            <Text style={styles.label}>Mã trong email</Text>
            <CodeField value={code} onChange={setCode} />
            <Field
              label="Mật khẩu mới"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              onSubmitEditing={() => void confirm()}
            />
            <Text style={type.small}>Ít nhất {PASSWORD_MIN_LENGTH} ký tự.</Text>
            {notice ? <Notice tone="success">{notice}</Notice> : null}
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button label="Đặt lại mật khẩu" onPress={() => void confirm()} loading={busy} disabled={code.length !== 6} />
            <Button
              label={cooldown.left > 0 ? `Gửi lại mã sau ${cooldown.left} giây` : "Gửi lại mã"}
              variant="ghost"
              disabled={cooldown.left > 0 || busy}
              onPress={async () => {
                if (await sendCode()) {
                  setCode("");
                  setNotice("Đã gửi mã mới. Mã cũ không còn dùng được.");
                }
              }}
            />
            <Button
              label="Đổi email"
              variant="ghost"
              onPress={() => {
                setStep("email");
                setError(null);
                setNotice(null);
              }}
            />
          </Card>
        )}

        <Text style={[type.body, { textAlign: "center" }]}>
          Nhớ ra mật khẩu rồi?{" "}
          <Link href="/login" style={styles.link}>
            Đăng nhập
          </Link>
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: space.sm, paddingTop: space.lg },
  email: { fontWeight: "700", color: colors.text },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  link: { color: colors.brandStrong, fontWeight: "700" },
});
