import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, shadow } from "../lib/theme";
import { Owl } from "./Owl";

const GREETING: Record<string, string> = {
  "/": "Need help with IELTS? 👋",
  "/practice": "Muốn luyện kỹ năng nào? Hỏi mình nhé 📚",
  "/vocabulary": "Cần giải thích một từ? ✍️",
  "/progress": "Muốn mình gợi ý cách tiến bộ nhanh hơn? 📈",
  "/account": "Need help with IELTS? 👋",
};

/**
 * The AI Tutor mascot, floating above the tab bar on every tab: there before
 * any chat opens so learners can see there is a tutor. A few seconds after a
 * tab opens it greets once; tapping it (or the bubble) opens the chat.
 */
export function TutorFab() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [bubbleFor, setBubbleFor] = useState<string | null>(null);

  useEffect(() => {
    const show = setTimeout(() => setBubbleFor(pathname), 2_500);
    const hide = setTimeout(() => setBubbleFor((current) => (current === pathname ? null : current)), 12_000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [pathname]);

  const open = () => {
    setBubbleFor(null);
    router.push("/tutor");
  };
  const bottom = 64 + insets.bottom;

  return (
    <View pointerEvents="box-none" style={[styles.root, { bottom }]}>
      {bubbleFor === pathname ? (
        <Pressable onPress={open} style={styles.bubble} accessibilityRole="button" accessibilityLabel="Mở IELTS AI Tutor">
          <Text style={styles.bubbleText}>{GREETING[pathname] ?? GREETING["/"]}</Text>
          <Text style={styles.bubbleHint}>✨ IELTS AI Tutor · chạm để chat</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Mở IELTS AI Tutor" style={styles.owl}>
        <Owl size={58} />
        <View style={styles.badge}>
          <View style={styles.dot} />
          <Text style={styles.badgeText}>AI Tutor</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", right: 12, alignItems: "flex-end", gap: 6 },
  bubble: { maxWidth: 230, backgroundColor: colors.surface, borderRadius: 16, borderBottomRightRadius: 4, borderWidth: 1, borderColor: colors.brandSoftBorder, paddingHorizontal: 12, paddingVertical: 9, marginRight: 22, ...shadow.card },
  bubbleText: { fontSize: 14, fontWeight: "800", color: colors.navy },
  bubbleHint: { marginTop: 2, fontSize: 12, fontWeight: "700", color: colors.brand },
  owl: { alignItems: "center" },
  badge: { marginTop: -6, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.navy, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#34d399" },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
});
