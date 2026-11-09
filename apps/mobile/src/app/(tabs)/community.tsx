import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Chip, PostCard } from "../../components/community";
import { Icon, type IconName } from "../../components/Icon";
import { Loading, Notice } from "../../components/ui";
import { listPosts, listTags, SORT_LABELS, takeFeedStale, type FeedSort, type Post, type Tag } from "../../lib/community";
import { colors, radius, space, type } from "../../lib/theme";

const SORTS: FeedSort[] = ["new", "top", "active"];

const HUB: { label: string; hint: string; icon: IconName; href: Href }[] = [
  { label: "Arena", hint: "Đấu từ vựng 1v1", icon: "arena", href: "/arena" },
  { label: "Bảng xếp hạng", hint: "Elo từ trận xếp hạng", icon: "trophy", href: "/arena/leaderboard" },
  { label: "Tìm tutor", hint: "Học cùng tutor đã xác minh", icon: "graduation", href: "/tutors" },
  { label: "Buổi học của tôi", hint: "Lịch học, thanh toán, đánh giá", icon: "calendar", href: "/tutors/bookings" },
];

type Feed = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: Post[]; nextCursor: string | null };

/** SOC-03 — the community feed on the app: sort, tags, saved posts, and a way to write. */
export default function CommunityTab() {
  const [sort, setSort] = useState<FeedSort>("new");
  const [tag, setTag] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);
  const [feed, setFeed] = useState<Feed>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++request.current;
    const result = await listPosts({ sort, tag: tag ?? undefined, saved });
    if (ticket !== request.current) return;
    setFeed(result.ok ? { kind: "ready", items: result.data.items, nextCursor: result.data.nextCursor } : { kind: "error" });
  }, [sort, tag, saved]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void listTags().then((result) => {
      if (result.ok) setTags(result.data);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (takeFeedStale()) void load();
    }, [load]),
  );

  const choose = (next: { sort?: FeedSort; tag?: string | null; saved?: boolean }) => {
    setFeed({ kind: "loading" });
    if (next.sort !== undefined) setSort(next.sort);
    if (next.tag !== undefined) setTag(next.tag);
    if (next.saved !== undefined) setSaved(next.saved);
  };

  const loadMore = async () => {
    if (feed.kind !== "ready" || !feed.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const ticket = request.current;
    const result = await listPosts({ sort, tag: tag ?? undefined, saved, cursor: feed.nextCursor });
    setLoadingMore(false);
    if (ticket !== request.current || !result.ok) return;
    setFeed((current) => (current.kind === "ready" ? { kind: "ready", items: [...current.items, ...result.data.items], nextCursor: result.data.nextCursor } : current));
  };

  const header = (
    <View style={{ gap: space.sm, marginBottom: space.sm }}>
      <Text style={type.eyebrow}>Cộng đồng</Text>
      <Text style={type.title}>Học IELTS cùng nhau</Text>
      {/* MOB-11: the website's "Cộng đồng" menu — Arena, ranking, tutors — as cards, so there is no seventh tab. */}
      <View style={styles.hubGrid}>
        {HUB.map((entry) => (
          <Pressable key={entry.label} accessibilityRole="button" onPress={() => router.push(entry.href)} style={({ pressed }) => [styles.hubCard, pressed && { opacity: 0.85 }]}>
            <View style={styles.hubIcon}>
              <Icon name={entry.icon} size={20} color={colors.brandStrong} />
            </View>
            <Text style={styles.hubTitle}>{entry.label}</Text>
            <Text style={type.small} numberOfLines={2}>
              {entry.hint}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push("/community/compose")} style={styles.compose}>
        <Text style={[type.body, { flex: 1 }]}>Hôm nay bạn học được gì?</Text>
        <View style={styles.composeButton}>
          <Icon name="plus" size={18} color="#fff" strokeWidth={2.4} />
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Pressable accessibilityRole="button" onPress={() => router.push("/community/achievements")} style={styles.shortcut}>
          <Icon name="trophy" size={18} color={colors.brandStrong} />
          <Text style={styles.shortcutText}>Thành tích</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: saved }} onPress={() => choose({ saved: !saved })} style={[styles.shortcut, saved && styles.shortcutOn]}>
          <Icon name="bookmark" size={18} color={colors.brandStrong} />
          <Text style={styles.shortcutText}>{saved ? "Đang xem bài đã lưu" : "Bài đã lưu"}</Text>
        </Pressable>
      </View>
      <View style={styles.segment}>
        {SORTS.map((value) => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: sort === value }} onPress={() => choose({ sort: value })} style={[styles.segmentButton, sort === value && styles.segmentOn]}>
            <Text style={[styles.segmentText, sort === value && { color: colors.text }]}>{SORT_LABELS[value]}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="Tất cả" active={!tag} onPress={() => choose({ tag: null })} />
        {tags.map((entry) => (
          <Chip key={entry.slug} label={`#${entry.label}`} active={tag === entry.slug} onPress={() => choose({ tag: tag === entry.slug ? null : entry.slug })} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["top"]}>
      <FlatList
        data={feed.kind === "ready" ? feed.items : []}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostCard post={item} onOpenTag={(slug) => choose({ tag: slug })} />}
        ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          feed.kind === "loading" ? (
            <Loading />
          ) : feed.kind === "error" ? (
            <Notice tone="danger">Không tải được bảng tin. Kéo xuống để thử lại.</Notice>
          ) : (
            <View style={styles.empty}>
              <Text style={type.heading}>{saved ? "Chưa có bài đã lưu" : "Chưa có bài viết"}</Text>
              <Text style={[type.body, { textAlign: "center" }]}>{saved ? "Bấm Lưu ở một bài để đọc lại sau." : tag ? "Chưa có bài nào với chủ đề này." : "Hãy là người đầu tiên chia sẻ!"}</Text>
            </View>
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand} style={{ margin: space.md }} /> : null}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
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
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 140 },
  compose: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderCyan, paddingLeft: space.md, paddingRight: 8, paddingVertical: 8 },
  composeButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  shortcut: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  shortcutOn: { backgroundColor: colors.brandSoft, borderColor: colors.brandSoftBorder },
  shortcutText: { fontSize: 13, fontWeight: "700", color: colors.brandInk },
  segment: { flexDirection: "row", backgroundColor: "#e2e8f0", borderRadius: radius.pill, padding: 3 },
  segmentButton: { flex: 1, paddingVertical: 7, borderRadius: radius.pill, alignItems: "center" },
  segmentOn: { backgroundColor: colors.surface },
  segmentText: { fontSize: 13, fontWeight: "700", color: colors.textMuted },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
  hubGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  hubCard: { width: "48.5%", flexGrow: 1, gap: 4, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderCyan },
  hubIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  hubTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
});
