import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { getUnreadCount } from "../lib/notifications";
import { colors } from "../lib/theme";
import { Icon } from "./Icon";

const RING_EVERY_MS = 4000;
const POLL_MS = 60_000;

/**
 * The bell on Home, like the website's: a count of unread notifications and,
 * while there are any, a short ring every few seconds until they are opened.
 */
export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [swing] = useState(() => new Animated.Value(0));

  const refresh = useCallback(async () => {
    const result = await getUnreadCount();
    if (result.ok) setUnread(result.data.unreadCount);
  }, []);

  // Re-read on every return to Home, and gently while it stays open.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => void refresh(), POLL_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  useEffect(() => {
    if (unread === 0) return;
    const ring = () =>
      Animated.sequence(
        [14, -12, 9, -6, 3, 0].map((toValue) => Animated.timing(swing, { toValue, duration: 90, easing: Easing.inOut(Easing.quad), useNativeDriver: true })),
      ).start();
    ring();
    const timer = setInterval(ring, RING_EVERY_MS);
    return () => clearInterval(timer);
  }, [unread, swing]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
      onPress={() => router.push("/notifications")}
      hitSlop={8}
      style={styles.button}
    >
      <Animated.View style={{ transform: [{ rotate: swing.interpolate({ inputRange: [-20, 20], outputRange: ["-20deg", "20deg"] }) }] }}>
        <Icon name="bell" color={colors.navy} size={24} />
      </Animated.View>
      {unread ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.tint,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "900" },
});
