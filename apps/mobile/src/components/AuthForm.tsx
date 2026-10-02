import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import { PASSWORD_MIN_LENGTH, useAccount } from "../lib/account";
import { colors, space, type } from "../lib/theme";
import { Owl } from "./Owl";
import { Button, Card, Field, Notice, Screen } from "./ui";

/** Sign-in and sign-up share one layout; the API does the validation. */
export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  const { signIn, register } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLogin = mode === "login";

  async function submit() {
    if (!email.trim() || !password) {
      setError("Hãy nhập email và mật khẩu.");
      return;
    }
    setBusy(true);
    setError(null);
    const outcome = isLogin ? await signIn(email, password) : await register(email, password, displayName);
    setBusy(false);
    if (outcome.kind === "error") setError(outcome.message);
    // ACC-09: a code was emailed; the account signs in once it is entered.
    else if (outcome.kind === "verify-email") router.push({ pathname: "/verify-email", params: { email: outcome.email } });
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={["top", "bottom"]}>
        <View style={styles.hero}>
          <Owl size={92} pose={isLogin ? "idle" : "happy"} />
          <Text style={styles.brand}>IELTS Water</Text>
          <Text style={[type.body, { textAlign: "center" }]}>
            {isLogin ? "Đăng nhập để tiếp tục học — dùng chung tài khoản với website." : "Tạo tài khoản miễn phí để lưu bài làm, chuỗi ngày học và tiến độ."}
          </Text>
        </View>
        <Card>
          {!isLogin ? <Field label="Tên hiển thị (không bắt buộc)" value={displayName} onChangeText={setDisplayName} autoCapitalize="words" /> : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            accessibilityLabel="Email"
          />
          <Field
            label="Mật khẩu"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={isLogin ? "current-password" : "new-password"}
            textContentType={isLogin ? "password" : "newPassword"}
            onSubmitEditing={() => void submit()}
            accessibilityLabel="Mật khẩu"
          />
          {!isLogin ? <Text style={type.small}>Ít nhất {PASSWORD_MIN_LENGTH} ký tự. Chúng tôi sẽ gửi mã xác thực tới email của bạn.</Text> : null}
          {isLogin && reset === "1" && !error ? <Notice tone="success">Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button label={isLogin ? "Đăng nhập" : "Tạo tài khoản"} onPress={() => void submit()} loading={busy} />
          {isLogin ? (
            <Link href="/forgot-password" style={[styles.link, { textAlign: "center", paddingVertical: space.xs }]}>
              Quên mật khẩu?
            </Link>
          ) : null}
        </Card>
        <Text style={[type.body, { textAlign: "center" }]}>
          {isLogin ? "Chưa có tài khoản? " : "Đã có tài khoản? "}
          <Link href={isLogin ? "/register" : "/login"} style={styles.link}>
            {isLogin ? "Đăng ký" : "Đăng nhập"}
          </Link>
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: space.sm, paddingTop: space.xl, paddingBottom: space.sm },
  brand: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  link: { color: colors.brandStrong, fontWeight: "700" },
});
