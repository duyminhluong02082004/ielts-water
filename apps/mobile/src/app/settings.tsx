import * as Linking from "expo-linking";
import { Redirect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CodeField, useCooldown } from "../components/CodeField";
import { Icon } from "../components/Icon";
import { Button, Card, Eyebrow, Field, Loading, Notice, Screen } from "../components/ui";
import { PASSWORD_MIN_LENGTH, RESEND_COOLDOWN_SECONDS, useAccount, type Account } from "../lib/account";
import {
  accountActionError,
  changePassword,
  confirmPasswordError,
  deactivateAccount,
  deleteAccount,
  listSessions,
  logoutEverywhere,
  passwordChangeErrors,
  revokeOtherSessions,
  sendVerificationCode,
  verificationCodeError,
  type SessionSummary,
} from "../lib/accountSecurity";
import { api, API_BASE_URL, WEB_BASE_URL, type ApiFailure } from "../lib/api";
import { confirmAction } from "../lib/confirm";
import { colors, space, type } from "../lib/theme";

/**
 * MOB-15 — account settings on the app, the website's /settings: email
 * confirmation, password, sign-in sessions, pausing and deleting the account.
 * Name, picture and the vocabulary reminder stay on the Account tab.
 */
export default function SettingsScreen() {
  const { state, refresh } = useAccount();
  // Deleting/pausing the account, a signed-out-everywhere session or an expired one all end here.
  if (state.status === "signed-out") return <Redirect href="/login" />;
  if (state.status === "offline") {
    return (
      <Screen>
        <Notice tone="danger">{`Không kết nối được máy chủ (${API_BASE_URL}). Kiểm tra mạng, hoặc máy chủ đang tắt.`}</Notice>
        <Button label="Thử lại" onPress={() => void refresh()} />
      </Screen>
    );
  }
  if (state.status !== "signed-in") return <Screen><Loading /></Screen>;
  return <Settings account={state.account} />;
}

function Settings({ account }: { account: Account }) {
  const { signOut } = useAccount();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen edges={["bottom"]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Cài đặt</Eyebrow>
        <Text style={type.title}>Cài đặt tài khoản</Text>
        <Text style={type.small}>Tên, ảnh đại diện và nhắc ôn từ vựng nằm ở thẻ Tài khoản.</Text>
      </View>

      <EmailCard account={account} />
      <PasswordCard />
      <SessionsCard onSignedOutEverywhere={signOut} />

      <Card>
        <Text style={type.heading}>Đăng xuất</Text>
        <Text style={type.body}>Đăng xuất khỏi thiết bị này. Bạn vẫn đăng nhập trên các thiết bị khác.</Text>
        <Button
          label="Đăng xuất"
          variant="secondary"
          loading={signingOut}
          icon={<Icon name="signOut" size={18} color={colors.brandStrong} />}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
          }}
        />
      </Card>

      <LeaveCard />

      <Card>
        <Text style={type.heading}>Chính sách</Text>
        <Text style={type.body}>Những gì chúng tôi lưu, gửi đi đâu, và AI được dùng thế nào.</Text>
        <View style={{ gap: 4 }}>
          <Button label="Quyền riêng tư" variant="ghost" onPress={() => void Linking.openURL(`${WEB_BASE_URL}/privacy`)} />
          <Button label="Điều khoản sử dụng" variant="ghost" onPress={() => void Linking.openURL(`${WEB_BASE_URL}/terms`)} />
          <Button label="Chính sách AI" variant="ghost" onPress={() => void Linking.openURL(`${WEB_BASE_URL}/ai-policy`)} />
        </View>
      </Card>
    </Screen>
  );
}

/** ACC-04 / ACC-09: confirm the address with the emailed 6-digit code, right here. */
function EmailCard({ account }: { account: Account }) {
  const { refresh } = useAccount();
  const [step, setStep] = useState<"idle" | "code">("idle");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cooldown = useCooldown(0);

  async function send() {
    if (busy || cooldown.left > 0) return;
    setBusy(true);
    setError(null);
    const result = await sendVerificationCode();
    setBusy(false);
    if (!result.ok) {
      setError(accountActionError(result.failure));
      return;
    }
    setCode("");
    setStep("code");
    cooldown.restart(RESEND_COOLDOWN_SECONDS);
  }

  async function verify() {
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    const result = await api<Account>("/auth/email-verification/verify", { body: { email: account.email, code } });
    setBusy(false);
    if (!result.ok) {
      setError(verificationCodeError(result.failure));
      return;
    }
    await refresh();
  }

  return (
    <Card>
      <Text style={type.heading}>Email</Text>
      <Text style={type.body}>{account.email}</Text>
      {account.emailVerified ? (
        <Notice tone="success">Email đã được xác thực.</Notice>
      ) : step === "idle" ? (
        <>
          <Notice>Email chưa được xác thực. Bấm gửi để nhận mã 6 chữ số qua email.</Notice>
          <Button label="Gửi mã xác thực" loading={busy} onPress={() => void send()} />
        </>
      ) : (
        <>
          <Text style={type.small}>Nhập mã 6 chữ số vừa gửi tới email của bạn.</Text>
          <CodeField value={code} onChange={setCode} onComplete={() => void verify()} />
          <Button label="Xác thực email" loading={busy} disabled={code.length !== 6} onPress={() => void verify()} />
          <Button
            label={cooldown.left > 0 ? `Gửi lại mã sau ${cooldown.left}s` : "Gửi lại mã"}
            variant="ghost"
            disabled={cooldown.left > 0}
            onPress={() => void send()}
          />
        </>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Card>
  );
}

/** ACC-06: other devices are signed out on success; this one is given a fresh session by the server. */
function PasswordCard() {
  const { refresh } = useAccount();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string; repeat?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function close() {
    setOpen(false);
    setCurrent("");
    setNext("");
    setRepeat("");
    setErrors({});
  }

  async function submit() {
    if (busy) return;
    const local: typeof errors = {};
    if (!current) local.current = "Hãy nhập mật khẩu hiện tại.";
    if (next.length < PASSWORD_MIN_LENGTH) local.next = `Mật khẩu mới cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
    else if (next === current) local.next = "Mật khẩu mới phải khác mật khẩu hiện tại.";
    if (next !== repeat) local.repeat = "Hai ô mật khẩu mới chưa khớp nhau.";
    if (local.current || local.next || local.repeat) {
      setErrors(local);
      return;
    }
    setBusy(true);
    setErrors({});
    const result = await changePassword(current, next);
    if (!result.ok) {
      setBusy(false);
      setErrors(passwordChangeErrors(result.failure));
      return;
    }
    close();
    setBusy(false);
    setDone(true);
    // Re-read the session: if the server did not keep this device signed in, the app returns to sign-in.
    await refresh();
  }

  return (
    <Card>
      <Text style={type.heading}>Đổi mật khẩu</Text>
      <Text style={type.body}>
        Bạn cần nhập mật khẩu hiện tại. <Text style={{ fontWeight: "700", color: colors.text }}>Đổi xong, mọi thiết bị khác sẽ bị đăng xuất</Text> — thiết bị này thì không.
      </Text>
      {done && !open ? <Notice tone="success">Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.</Notice> : null}
      {open ? (
        <View style={{ gap: space.sm }}>
          <Field label="Mật khẩu hiện tại" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" error={errors.current} />
          <Field label="Mật khẩu mới" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" error={errors.next} />
          <Text style={type.small}>Ít nhất {PASSWORD_MIN_LENGTH} ký tự.</Text>
          <Field label="Nhập lại mật khẩu mới" value={repeat} onChangeText={setRepeat} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" error={errors.repeat} />
          {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
          <Button label="Đổi mật khẩu" loading={busy} onPress={() => void submit()} />
          <Button label="Huỷ" variant="ghost" onPress={close} disabled={busy} />
        </View>
      ) : (
        <Button
          label="Đổi mật khẩu…"
          variant="secondary"
          onPress={() => {
            setOpen(true);
            setDone(false);
          }}
        />
      )}
    </Card>
  );
}

/** ACC-07: where the account is signed in, and a way to end the sessions that are not this one. */
function SessionsCard({ onSignedOutEverywhere }: { onSignedOutEverywhere: () => Promise<void> }) {
  const { refresh } = useAccount();
  // A 401 means the session ended elsewhere: re-read it so the app returns to sign-in.
  const endedSession = useCallback(
    (failure: ApiFailure) => {
      if (failure.kind === "http" && failure.status === 401) void refresh();
    },
    [refresh],
  );
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"others" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await listSessions();
    if (!result.ok) {
      endedSession(result.failure);
      setFailed(true);
      return;
    }
    setFailed(false);
    setSessions(result.data);
  }, [endedSession]);

  useEffect(() => {
    let cancelled = false;
    void listSessions().then((result) => {
      if (cancelled) return;
      if (result.ok) setSessions(result.data);
      else {
        endedSession(result.failure);
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [endedSession]);

  function revokeOthers() {
    confirmAction(
      { title: "Đăng xuất các thiết bị khác?", message: "Mọi thiết bị khác sẽ phải đăng nhập lại. Thiết bị này vẫn đăng nhập.", confirmLabel: "Đăng xuất" },
      async () => {
        setBusy("others");
        setError(null);
        const result = await revokeOtherSessions();
        if (!result.ok) {
          endedSession(result.failure);
          setError(accountActionError(result.failure));
        }
        await load();
        setBusy(null);
      },
    );
  }

  function signOutAll() {
    confirmAction(
      { title: "Đăng xuất khỏi mọi thiết bị?", message: "Bạn sẽ bị đăng xuất khỏi tất cả thiết bị, kể cả thiết bị này, và cần đăng nhập lại.", confirmLabel: "Đăng xuất tất cả", destructive: true },
      async () => {
        setBusy("all");
        setError(null);
        const result = await logoutEverywhere();
        if (!result.ok) {
          setBusy(null);
          endedSession(result.failure);
          setError(accountActionError(result.failure));
          return;
        }
        await onSignedOutEverywhere();
      },
    );
  }

  const others = (sessions ?? []).filter((session) => !session.current).length;

  return (
    <Card>
      <Text style={type.heading}>Phiên đăng nhập</Text>
      <Text style={type.body}>Những nơi tài khoản của bạn đang đăng nhập. Nếu thấy một phiên lạ, hãy đăng xuất các thiết bị khác rồi đổi mật khẩu.</Text>
      {failed ? (
        <Notice tone="danger">Chưa tải được danh sách phiên. Thử lại sau nhé.</Notice>
      ) : sessions === null ? (
        <Loading />
      ) : (
        <View>
          {sessions.map((session) => (
            <View key={session.id} style={styles.session}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <Text style={[type.body, { color: colors.text, fontWeight: "700" }]}>Hoạt động lần cuối: {formatWhen(session.lastUsedAt)}</Text>
                {session.current ? <Text style={styles.badge}>Thiết bị này</Text> : null}
              </View>
              <Text style={type.small}>Bắt đầu {formatWhen(session.createdAt)}</Text>
              {appLabel(session.userAgent) ? <Text style={[type.small, { color: colors.text }]}>{appLabel(session.userAgent)}</Text> : null}
              {session.userAgent ? <Text style={[type.small, { color: colors.textFaint, fontSize: 11 }]}>{session.userAgent}</Text> : null}
            </View>
          ))}
        </View>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {sessions && others > 0 ? (
        <Button label={`Đăng xuất ${others} thiết bị khác`} variant="secondary" loading={busy === "others"} disabled={busy !== null} onPress={revokeOthers} />
      ) : sessions ? (
        <Text style={type.small}>Bạn chỉ đang đăng nhập trên thiết bị này.</Text>
      ) : null}
      <Button label="Đăng xuất khỏi mọi thiết bị" variant="ghost" loading={busy === "all"} disabled={busy !== null} onPress={signOutAll} />
    </Card>
  );
}

type LeaveAction = "deactivate" | "delete";

/** ACC-08: pause (reversible) and delete (not), both behind the password, as on the website. */
function LeaveCard() {
  const { signOut } = useAccount();
  const [open, setOpen] = useState<LeaveAction | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; form?: string }>({});

  function choose(action: LeaveAction | null) {
    setOpen(action);
    setPassword("");
    setErrors({});
  }

  function run(action: LeaveAction) {
    if (busy) return;
    if (!password) {
      setErrors({ password: "Hãy nhập mật khẩu của bạn." });
      return;
    }
    const go = async () => {
      setBusy(true);
      setErrors({});
      const result = action === "delete" ? await deleteAccount(password) : await deactivateAccount(password);
      if (!result.ok) {
        setBusy(false);
        setErrors(confirmPasswordError(result.failure));
        return;
      }
      // The server has revoked every session and cleared the cookie; this brings the app in line and returns to sign-in.
      await signOut();
    };
    if (action === "delete") {
      confirmAction(
        { title: "Xoá vĩnh viễn tài khoản?", message: "Toàn bộ từ vựng, bài làm và bài viết của bạn sẽ bị xoá. Không thể hoàn tác.", confirmLabel: "Xoá vĩnh viễn", destructive: true },
        () => void go(),
      );
    } else void go();
  }

  return (
    <Card>
      <Text style={type.heading}>Tạm dừng hoặc rời đi</Text>

      <View style={styles.section}>
        <Text style={[type.body, { color: colors.text, fontWeight: "700" }]}>Tạm khoá tài khoản</Text>
        <Text style={type.body}>
          Bạn sẽ được đăng xuất khỏi mọi thiết bị và không đăng nhập được cho tới khi mở lại.{" "}
          <Text style={{ fontWeight: "700", color: colors.text }}>Không có gì bị xoá</Text> — từ vựng, bài làm và bài viết vẫn còn nguyên. Mở lại trên website bằng mật khẩu cũ.
        </Text>
        {open === "deactivate" ? (
          <ConfirmForm label="Tạm khoá tài khoản" password={password} onPassword={setPassword} errors={errors} busy={busy} onSubmit={() => run("deactivate")} onCancel={() => choose(null)} />
        ) : (
          <Button label="Tạm khoá…" variant="secondary" onPress={() => choose("deactivate")} />
        )}
      </View>

      <View style={styles.section}>
        <Text style={[type.body, { color: colors.danger, fontWeight: "700" }]}>Xoá tài khoản</Text>
        <Text style={type.body}>
          Xoá vĩnh viễn tài khoản cùng <Text style={{ fontWeight: "700", color: colors.danger }}>toàn bộ từ vựng đã lưu, bài làm và bài viết</Text>. Không thể hoàn tác và không có bản sao nào được giữ lại. Email được giải phóng nên bạn vẫn có thể đăng ký lại — nhưng bắt đầu từ con số không.
        </Text>
        {open === "delete" ? (
          <ConfirmForm label="Xoá vĩnh viễn" password={password} onPassword={setPassword} errors={errors} busy={busy} onSubmit={() => run("delete")} onCancel={() => choose(null)} />
        ) : (
          <Button label="Xoá tài khoản…" variant="secondary" onPress={() => choose("delete")} />
        )}
      </View>
    </Card>
  );
}

function ConfirmForm({
  label,
  password,
  onPassword,
  errors,
  busy,
  onSubmit,
  onCancel,
}: {
  label: string;
  password: string;
  onPassword: (value: string) => void;
  errors: { password?: string; form?: string };
  busy: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={{ gap: space.sm }}>
      <Field label="Nhập mật khẩu để xác nhận" value={password} onChangeText={onPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" error={errors.password} />
      {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
      <Button label={label} loading={busy} onPress={onSubmit} />
      <Button label="Huỷ" variant="ghost" disabled={busy} onPress={onCancel} />
    </View>
  );
}

/** A short label when the user-agent is clearly this app's own network stack; otherwise none (the raw string is still shown). */
function appLabel(userAgent: string | null): string | null {
  if (!userAgent) return null;
  if (/okhttp/i.test(userAgent)) return "Ứng dụng IELTS Water (Android)";
  if (/CFNetwork|Darwin/i.test(userAgent)) return "Ứng dụng IELTS Water (iOS)";
  if (/expo/i.test(userAgent)) return "Ứng dụng IELTS Water";
  return null;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString("vi-VN")} ${date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;
}

const styles = StyleSheet.create({
  session: { paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border, gap: 2 },
  badge: { fontSize: 12, fontWeight: "800", color: colors.success, backgroundColor: colors.successSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  section: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
});
