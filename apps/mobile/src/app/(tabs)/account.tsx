import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Avatar } from "../../components/Avatar";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Screen } from "../../components/ui";
import { displayNameOf, useAccount } from "../../lib/account";
import { api, timeZone, WEB_BASE_URL } from "../../lib/api";
import { pickAndUploadAvatar, removeAvatar } from "../../lib/avatar";
import { getPreferences, savePreferences, type NotificationPreferences } from "../../lib/notifications";
import { formatStudyTime } from "../../lib/skills";
import { colors, radius, space, type } from "../../lib/theme";

type Overview = {
  overall: { completedActivities: number; studyTimeSeconds: number };
  skills: {
    reading: { completedLessons: number; totalLessons: number };
    listening: { completedTests: number; totalTests: number };
    writing: { completedTasks: number; totalTasks: number };
    speaking: { completedTopics: number; totalTopics: number };
  };
};

type Streak = { currentStreak: number; longestStreak: number };

/**
 * ACC-11 on the app — the profile (picture, name, achievements) and the
 * settings that matter on a phone (the vocabulary reminder), with the rest of
 * the account (password, sessions, deletion) one tap away on the website.
 */
export default function AccountScreen() {
  const { state, signOut, refresh } = useAccount();
  const [signingOut, setSigningOut] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [editingName, setEditingName] = useState<string | null>(null);
  const [busy, setBusy] = useState<"avatar" | "name" | "prefs" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void api<Overview>("/progress").then((result) => result.ok && setOverview(result.data));
      void api<Streak>(`/progress/streak?tz=${encodeURIComponent(timeZone())}`).then((result) => result.ok && setStreak(result.data));
      void getPreferences().then((result) => result.ok && setPreferences(result.data));
    }, []),
  );

  if (state.status !== "signed-in") return null;
  const { account } = state;

  async function changeAvatar() {
    setBusy("avatar");
    setMessage(null);
    const result = await pickAndUploadAvatar();
    setBusy(null);
    if (result === "cancelled") return;
    if ("error" in result) setMessage(result.error);
    else await refresh();
  }

  async function deleteAvatar() {
    setBusy("avatar");
    const result = await removeAvatar();
    setBusy(null);
    if (result.ok) await refresh();
    else setMessage("Chưa xoá được ảnh. Hãy thử lại.");
  }

  async function saveName() {
    if (editingName === null) return;
    const name = editingName.trim();
    setBusy("name");
    const result = await api("/auth/me", { method: "PATCH", body: { displayName: name || null } });
    setBusy(null);
    if (result.ok) {
      setEditingName(null);
      await refresh();
    } else setMessage("Chưa đổi được tên. Hãy thử lại.");
  }

  async function updateReminder(next: NotificationPreferences["vocabularyDue"]) {
    if (!preferences) return;
    const previous = preferences;
    const updated = { vocabularyDue: { ...next, timeZone: timeZone() } };
    setPreferences(updated);
    setBusy("prefs");
    const result = await savePreferences(updated);
    setBusy(null);
    if (!result.ok) {
      setPreferences(previous);
      setMessage("Chưa lưu được cài đặt nhắc nhở.");
    }
  }

  const reminder = preferences?.vocabularyDue;

  return (
    <Screen>
      <View style={{ gap: 4, paddingTop: space.sm }}>
        <Eyebrow>Tài khoản</Eyebrow>
        <Text style={type.title}>Hồ sơ của bạn</Text>
      </View>

      <Card>
        <View style={styles.profile}>
          <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" onPress={() => void changeAvatar()} disabled={busy !== null}>
            <Avatar account={account} size={80} />
            <View style={styles.cameraBadge}>
              <Icon name="camera" size={14} color="#fff" />
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            {editingName === null ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Đổi tên hiển thị" onPress={() => setEditingName(account.displayName ?? "")}>
                <Text style={type.heading}>{displayNameOf(account)}</Text>
                <Text style={styles.link}>Đổi tên</Text>
              </Pressable>
            ) : (
              <View style={{ gap: 6 }}>
                <TextInput
                  value={editingName}
                  onChangeText={setEditingName}
                  autoFocus
                  maxLength={100}
                  placeholder="Tên hiển thị"
                  placeholderTextColor={colors.textFaint}
                  accessibilityLabel="Tên hiển thị"
                  style={styles.input}
                />
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => void saveName()} disabled={busy === "name"}>
                    <Text style={styles.link}>{busy === "name" ? "Đang lưu…" : "Lưu"}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setEditingName(null)}>
                    <Text style={[styles.link, { color: colors.textFaint }]}>Huỷ</Text>
                  </Pressable>
                </View>
              </View>
            )}
            <Text style={type.small}>{account.email}</Text>
            <Text style={type.small}>Tham gia {new Date(account.createdAt).toLocaleDateString("vi-VN")}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: space.md }}>
          <Pressable accessibilityRole="button" onPress={() => void changeAvatar()} disabled={busy !== null}>
            <Text style={styles.link}>{busy === "avatar" ? "Đang tải ảnh…" : "Đổi ảnh đại diện"}</Text>
          </Pressable>
          {account.avatarUrl ? (
            <Pressable accessibilityRole="button" onPress={() => void deleteAvatar()} disabled={busy !== null}>
              <Text style={[styles.link, { color: colors.danger }]}>Xoá ảnh</Text>
            </Pressable>
          ) : null}
        </View>
        {message ? <Text style={styles.warn}>{message}</Text> : null}
      </Card>

      <Card>
        <Text style={type.heading}>Thành tích học</Text>
        <View style={styles.stats}>
          <Stat label="Chuỗi hiện tại" value={streak ? `${streak.currentStreak} ngày` : "—"} accent />
          <Stat label="Chuỗi dài nhất" value={streak ? `${streak.longestStreak} ngày` : "—"} />
          <Stat label="Thời gian học" value={overview ? formatStudyTime(overview.overall.studyTimeSeconds) : "—"} />
          <Stat label="Bài đã làm trọn" value={overview ? String(overview.overall.completedActivities) : "—"} />
        </View>
        {overview ? (
          <View style={{ gap: 6 }}>
            <SkillLine label="Reading" value={`${overview.skills.reading.completedLessons}/${overview.skills.reading.totalLessons} bài`} />
            <SkillLine label="Listening" value={`${overview.skills.listening.completedTests}/${overview.skills.listening.totalTests} đề`} />
            <SkillLine label="Writing" value={`${overview.skills.writing.completedTasks}/${overview.skills.writing.totalTasks} đề`} />
            <SkillLine label="Speaking" value={`${overview.skills.speaking.completedTopics}/${overview.skills.speaking.totalTopics} chủ đề`} />
          </View>
        ) : null}
      </Card>

      <Card>
        <Text style={type.heading}>Nhắc ôn từ vựng</Text>
        <View style={styles.row}>
          <Text style={[type.body, { flex: 1 }]}>Thông báo khi có từ đến hạn ôn</Text>
          <Switch
            value={reminder?.enabled ?? false}
            disabled={!reminder || busy === "prefs"}
            onValueChange={(enabled) => reminder && void updateReminder({ ...reminder, enabled })}
            trackColor={{ true: colors.brand, false: colors.border }}
            accessibilityLabel="Nhắc ôn từ vựng"
          />
        </View>
        {reminder?.enabled ? (
          <View style={styles.row}>
            <Text style={[type.body, { flex: 1 }]}>Giờ nhắc</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sớm hơn một giờ"
              onPress={() => void updateReminder({ ...reminder, preferredHour: (reminder.preferredHour + 23) % 24 })}
              style={styles.step}
            >
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.hour}>{String(reminder.preferredHour).padStart(2, "0")}:00</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Muộn hơn một giờ"
              onPress={() => void updateReminder({ ...reminder, preferredHour: (reminder.preferredHour + 1) % 24 })}
              style={styles.step}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={type.small}>Cùng cài đặt với website. Thông báo hiện ở chuông trên Trang chủ.</Text>
      </Card>

      <Card>
        <Text style={type.heading}>Bảo mật & tài khoản</Text>
        <Text style={type.body}>Đổi mật khẩu, xem các phiên đăng nhập hoặc xoá tài khoản trên website.</Text>
        <Button
          label="Mở cài đặt trên web"
          variant="secondary"
          icon={<Icon name="external" size={18} color={colors.brandStrong} />}
          onPress={() => void Linking.openURL(`${WEB_BASE_URL}/settings`)}
        />
      </Card>

      <Button
        label="Đăng xuất"
        variant="ghost"
        loading={signingOut}
        icon={<Icon name="signOut" size={18} color={colors.brandStrong} />}
        onPress={async () => {
          setSigningOut(true);
          await signOut();
          setSigningOut(false);
        }}
      />
    </Screen>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, accent && { color: colors.fire }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SkillLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.skillLine}>
      <Text style={[type.body, { color: colors.text, fontWeight: "700" }]}>{label}</Text>
      <Text style={type.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: space.md },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brandStrong,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  link: { fontSize: 14, fontWeight: "700", color: colors.brandStrong },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, fontSize: 16, color: colors.text },
  warn: { fontSize: 13, color: colors.danger },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexBasis: "47%", flexGrow: 1, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, gap: 2 },
  statValue: { fontSize: 18, fontWeight: "900", color: colors.text },
  statLabel: { fontSize: 12, fontWeight: "700", color: colors.textFaint },
  skillLine: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  stepText: { fontSize: 18, fontWeight: "800", color: colors.text },
  hour: { minWidth: 56, textAlign: "center", fontSize: 16, fontWeight: "800", color: colors.text },
});
