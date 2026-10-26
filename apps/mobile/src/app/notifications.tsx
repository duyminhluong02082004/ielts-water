import * as Linking from "expo-linking";
import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, type IconName } from "../components/Icon";
import { Loading, Notice } from "../components/ui";
import { WEB_BASE_URL } from "../lib/api";
import { appRouteFor, listNotifications, markAllRead, timeAgo, type AppNotification } from "../lib/notifications";
import { colors, radius, space, type } from "../lib/theme";

const ICON: Record<AppNotification["icon"], IconName> = {
  writing: "writing",
  speaking: "speaking",
  listening: "listening",
  reading: "reading",
  vocabulary: "vocabulary",
  security: "shield",
  community: "community",
};

/**
 * NOTIF-02 on the app — the notifications list. Opening it marks everything
 * read (as opening the website's bell does), while the ones that were unread
 * stay highlighted for this visit.
 */
export default function NotificationsScreen() {
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function load(markRead: boolean) {
    const result = await listNotifications();
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setItems(result.data.items);
    const unread = result.data.items.filter((item) => !item.readAt).map((item) => item.id);
    if (unread.length) setFresh(new Set(unread));
    if (markRead && result.data.unreadCount > 0) void markAllRead();
  }

  useEffect(() => {
    let cancelled = false;
    void listNotifications().then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setFailed(true);
        return;
      }
      setItems(result.data.items);
      setFresh(new Set(result.data.items.filter((item) => !item.readAt).map((item) => item.id)));
      if (result.data.unreadCount > 0) void markAllRead();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function open(item: AppNotification) {
    const target = appRouteFor(item.href);
    if (!target) return;
    if ("route" in target) router.push(target.route);
    else void Linking.openURL(`${WEB_BASE_URL}${target.web}`);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title: "Thông báo" }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(true);
              setRefreshing(false);
            }}
            tintColor={colors.brand}
          />
        }
      >
        {failed && !items ? (
          <Notice tone="danger">Không tải được thông báo. Kéo xuống để thử lại.</Notice>
        ) : !items ? (
          <Loading />
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="bell" size={40} color={colors.textFaint} />
            <Text style={type.heading}>Chưa có thông báo</Text>
            <Text style={[type.body, { textAlign: "center" }]}>
              Khi AI chấm xong bài, có từ đến hạn ôn, hoặc có đăng nhập mới vào tài khoản, bạn sẽ thấy ở đây.
            </Text>
          </View>
        ) : (
          items.map((item) => {
            const target = appRouteFor(item.href);
            return (
              <Pressable
                key={item.id}
                accessibilityRole={target ? "button" : undefined}
                disabled={!target}
                onPress={() => open(item)}
                style={({ pressed }) => [styles.item, fresh.has(item.id) && styles.itemFresh, pressed && { opacity: 0.85 }]}
              >
                <View style={[styles.icon, item.icon === "security" && { backgroundColor: colors.fireSoft }]}>
                  <Icon name={ICON[item.icon]} size={20} color={item.icon === "security" ? colors.fire : colors.brandStrong} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.title}>{item.title}</Text>
                  {item.body ? <Text style={type.body}>{item.body}</Text> : null}
                  <Text style={type.small}>{timeAgo(item.createdAt)}</Text>
                </View>
                {fresh.has(item.id) ? <View style={styles.dot} /> : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.sm, paddingBottom: space.xl * 2 },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl * 2, paddingHorizontal: space.lg },
  item: { flexDirection: "row", gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  itemFresh: { borderColor: colors.brandSoftBorder, backgroundColor: "#f0fdff" },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15, fontWeight: "800", color: colors.text },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand, marginTop: 6 },
});
