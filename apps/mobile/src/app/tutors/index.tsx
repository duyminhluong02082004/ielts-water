import * as Linking from "expo-linking";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { AuthorAvatar, Chip } from "../../components/community";
import { RatingSummary, TutorBadges } from "../../components/tutors";
import { Button, Loading, Notice } from "../../components/ui";
import { WEB_BASE_URL } from "../../lib/api";
import { formatVnd, listTutors, SKILLS, SKILL_LABELS, type Skill, type TutorCard } from "../../lib/tutors";
import { colors, radius, space, type } from "../../lib/theme";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: TutorCard[] };

/** TUT-01 on the app — tutors an admin has approved after checking identity and IELTS result. */
export default function TutorsScreen() {
  const [skill, setSkill] = useState<Skill | null>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((result: Awaited<ReturnType<typeof listTutors>>) => {
    setState(result.ok ? { kind: "ready", items: result.data.items } : { kind: "error" });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listTutors(skill ?? undefined).then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [skill, apply]);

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
            apply(await listTutors(skill ?? undefined));
            setRefreshing(false);
          }}
        />
      }
    >
      <Stack.Screen options={{ title: "Tìm tutor" }} />
      <View style={{ gap: 4 }}>
        <Text style={type.eyebrow}>Tutor đã xác minh</Text>
        <Text style={type.title}>Học cùng tutor IELTS</Text>
        <Text style={type.body}>Mỗi tutor ở đây đều được đội IELTS Water kiểm tra kết quả IELTS và phỏng vấn video trực tiếp trước khi hiển thị. Học phí trả qua nền tảng.</Text>
      </View>
      <Button label="Buổi học của tôi" variant="secondary" onPress={() => router.push("/tutors/bookings")} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="Tất cả" active={skill === null} onPress={() => setSkill(null)} />
        {SKILLS.map((value) => (
          <Chip key={value} label={SKILL_LABELS[value]} active={skill === value} onPress={() => setSkill(skill === value ? null : value)} />
        ))}
      </ScrollView>

      {state.kind === "loading" ? <Loading /> : null}
      {state.kind === "error" ? <Notice tone="danger">Không tải được danh sách tutor. Kéo xuống để thử lại.</Notice> : null}
      {state.kind === "ready" && state.items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={type.heading}>{skill ? `Chưa có tutor ${SKILL_LABELS[skill]}` : "Chưa có tutor nào được duyệt"}</Text>
          <Text style={[type.body, { textAlign: "center" }]}>Bạn là giáo viên IELTS? Gửi hồ sơ trên web để trở thành một trong những tutor đầu tiên.</Text>
        </View>
      ) : null}
      {state.kind === "ready"
        ? state.items.map((tutor) => (
            <Pressable key={tutor.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/tutors/[profileId]", params: { profileId: tutor.id } })} style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <AuthorAvatar author={tutor.tutor} size={52} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {tutor.tutor.displayName}
                  </Text>
                  <Text style={type.small}>{tutor.teachingYears > 0 ? `${tutor.teachingYears} năm kinh nghiệm` : "Tutor mới"}</Text>
                </View>
              </View>
              <Text style={styles.headline}>{tutor.headline}</Text>
              <TutorBadges tutor={tutor} />
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <RatingSummary rating={tutor.rating} />
                {tutor.hourlyRateVnd ? (
                  <Text style={type.small}>
                    <Text style={styles.rate}>{formatVnd(tutor.hourlyRateVnd)}</Text>/giờ
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))
        : null}
      <View style={styles.apply}>
        <Text style={type.body}>Muốn dạy trên IELTS Water? Hồ sơ gia sư, bảng điều khiển và lịch dạy làm trên web.</Text>
        <Button label="Mở trên web" variant="secondary" onPress={() => void Linking.openURL(`${WEB_BASE_URL}/tutors/apply`)} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderCyan, padding: space.md, gap: space.sm },
  name: { fontSize: 17, fontWeight: "800", color: colors.text },
  headline: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  rate: { fontSize: 16, fontWeight: "800", color: colors.brandInk },
  apply: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.brandSoft },
});
