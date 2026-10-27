import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Loading, Notice } from "../../components/ui";
import { listAchievements, markFeedStale, shareAchievement, type Achievement } from "../../lib/community";
import { colors, radius, space, type } from "../../lib/theme";

/** SOC-03 — the learner's achievements (SOC-02): recomputed by the server, shared once with a verified badge. */
export default function AchievementsScreen() {
  const [items, setItems] = useState<Achievement[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);

  const apply = useCallback((result: Awaited<ReturnType<typeof listAchievements>>) => {
    if (result.ok) {
      setItems(result.data);
      setFailed(false);
    } else setFailed(true);
  }, []);
  const load = useCallback(async () => apply(await listAchievements()), [apply]);

  useEffect(() => {
    let cancelled = false;
    void listAchievements().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  const share = (item: Achievement) =>
    Alert.alert(`Chia sẻ "${item.title}"?`, "Bài chia sẻ sẽ hiện trên Cộng đồng kèm dấu xác thực.", [
      { text: "Huỷ", style: "cancel" },
      {
        text: "Chia sẻ",
        onPress: async () => {
          setSharing(item.key);
          const result = await shareAchievement(item.key);
          setSharing(null);
          if (result.ok) {
            markFeedStale();
            setItems((current) => current?.map((entry) => (entry.key === item.key ? { ...entry, sharedPostId: result.data.id } : entry)) ?? null);
          } else Alert.alert("Chưa chia sẻ được", "Hãy thử lại.");
        },
      },
    ]);

  const earned = items?.filter((item) => item.earned) ?? [];
  const locked = items?.filter((item) => !item.earned) ?? [];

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
      <Stack.Screen options={{ title: "Thành tích" }} />
      <Text style={type.body}>Thành tích được tính từ chính kết quả luyện tập của bạn — không thể tự khai.</Text>
      {failed && !items ? <Notice tone="danger">Không tải được thành tích. Kéo xuống để thử lại.</Notice> : null}
      {!items && !failed ? <Loading /> : null}
      {items ? (
        <>
          <Text style={styles.section}>Đã đạt · {earned.length}</Text>
          {earned.length === 0 ? <Notice>Chưa có thành tích nào. Hoàn thành bài luyện đầu tiên để mở khoá!</Notice> : null}
          {earned.map((item) => (
            <View key={item.key} style={styles.card}>
              <Text style={styles.icon}>{item.icon}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={type.small}>{item.description}</Text>
                {item.sharedPostId ? (
                  <Pressable onPress={() => router.push({ pathname: "/community/[postId]", params: { postId: item.sharedPostId as string } })}>
                    <Text style={styles.link}>Đã chia sẻ · Xem bài</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" disabled={sharing === item.key} onPress={() => share(item)} style={styles.shareButton}>
                    <Text style={styles.shareText}>{sharing === item.key ? "Đang chia sẻ…" : "Chia sẻ lên cộng đồng"}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}

          <Text style={styles.section}>Chưa đạt · {locked.length}</Text>
          {locked.map((item) => (
            <View key={item.key} style={[styles.card, { opacity: 0.75 }]}>
              <Text style={styles.icon}>{item.icon}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
                <Text style={type.small}>{item.description}</Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.round((item.progress.value / item.progress.target) * 100)}%` }]} />
                </View>
                <Text style={type.small}>
                  {item.progress.value} / {item.progress.target}
                </Text>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.sm, paddingBottom: space.xl * 2 },
  section: { marginTop: space.sm, fontSize: 12, fontWeight: "800", letterSpacing: 1, color: colors.textFaint, textTransform: "uppercase" },
  card: { flexDirection: "row", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  icon: { fontSize: 30 },
  title: { fontSize: 16, fontWeight: "800", color: "#065f46" },
  link: { marginTop: 4, fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  shareButton: { marginTop: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.brandSoftBorder, backgroundColor: colors.brandSoft },
  shareText: { fontSize: 13, fontWeight: "700", color: colors.brandInk },
  track: { marginTop: 4, height: 6, borderRadius: 3, backgroundColor: "#e2e8f0", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.brand },
});
