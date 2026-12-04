import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { AuthorAvatar, PostCard, UserReportSheet } from "../../../components/community";
import { Loading, Notice } from "../../../components/ui";
import { useAccount } from "../../../lib/account";
import { getPublicProfile, listBlocked, listPosts, markFeedStale, setBlocked, type Post, type PublicProfile } from "../../../lib/community";
import { colors, radius, space, type } from "../../../lib/theme";

type Load = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; profile: PublicProfile; posts: Post[] };

async function fetchProfile(userId: string): Promise<{ state: Load; blocked: boolean }> {
  const [profile, posts, blocks] = await Promise.all([getPublicProfile(userId), listPosts({ author: userId }), listBlocked()]);
  if (!profile.ok) return { state: profile.failure.kind === "http" && profile.failure.status === 404 ? { kind: "missing" } : { kind: "error" }, blocked: false };
  return { state: { kind: "ready", profile: profile.data, posts: posts.ok ? posts.data.items : [] }, blocked: blocks.ok && blocks.data.some((entry) => entry.id === userId) };
}

/** SOC-03 — a learner's public page: name, picture, join date, posts. Report or block from here. */
export default function ProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { state: account } = useAccount();
  const isSelf = account.status === "signed-in" && account.account.id === userId;
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [blocked, setBlockedState] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((next: { state: Load; blocked: boolean }) => {
    setState(next.state);
    setBlockedState(next.blocked);
  }, []);
  const load = useCallback(async () => apply(await fetchProfile(userId)), [apply, userId]);

  useEffect(() => {
    let cancelled = false;
    void fetchProfile(userId).then((next) => {
      if (!cancelled) apply(next);
    });
    return () => {
      cancelled = true;
    };
  }, [apply, userId]);

  const toggleBlock = () => {
    const apply = async (next: boolean) => {
      const result = await setBlocked(userId, next);
      if (result.ok) {
        setBlockedState(next);
        markFeedStale();
      }
    };
    if (blocked) void apply(false);
    else
      Alert.alert("Chặn người này?", "Bạn sẽ không thấy bài viết và bình luận của họ, và họ không thể bình luận bài của bạn.", [
        { text: "Huỷ", style: "cancel" },
        { text: "Chặn", style: "destructive", onPress: () => void apply(true) },
      ]);
  };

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
      <Stack.Screen options={{ title: state.kind === "ready" ? state.profile.displayName : "Hồ sơ" }} />
      {state.kind === "loading" ? <Loading /> : null}
      {state.kind === "missing" ? <Notice>Không tìm thấy người dùng này.</Notice> : null}
      {state.kind === "error" ? <Notice tone="danger">Không tải được hồ sơ. Kéo xuống để thử lại.</Notice> : null}
      {state.kind === "ready" ? (
        <>
          <View style={styles.header}>
            <AuthorAvatar author={state.profile} size={64} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={type.heading}>{state.profile.displayName}</Text>
              <Text style={type.small}>
                Tham gia {new Date(state.profile.joinedAt).toLocaleDateString("vi-VN")} · {state.profile.posts} bài viết công khai
              </Text>
            </View>
          </View>
          {isSelf ? null : (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Pressable accessibilityRole="button" onPress={() => setReporting(true)} style={styles.button}>
                <Text style={styles.buttonText}>Báo cáo người dùng</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={toggleBlock} style={styles.button}>
                <Text style={[styles.buttonText, !blocked && { color: colors.danger }]}>{blocked ? "Bỏ chặn" : "Chặn"}</Text>
              </Pressable>
            </View>
          )}
          {blocked ? <Notice>Bạn đã chặn người này. Bài viết của họ sẽ không hiện trong bảng tin của bạn.</Notice> : null}
          {state.posts.length === 0 ? <Text style={[type.body, { textAlign: "center", marginTop: space.md }]}>{isSelf ? "Bạn chưa đăng bài nào." : "Chưa có bài viết."}</Text> : null}
          {state.posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </>
      ) : null}
      <UserReportSheet visible={reporting} targetId={userId} onClose={() => setReporting(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.sm, paddingBottom: space.xl * 2 },
  header: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  button: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  buttonText: { fontSize: 14, fontWeight: "700", color: colors.textMuted },
});
