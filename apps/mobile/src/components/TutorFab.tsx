import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, shadow, TAB_BAR_CONTENT_HEIGHT } from "../lib/theme";
import { Owl } from "./Owl";

const GREETING: Record<string, string> = {
  "/practice": "Muốn luyện kỹ năng nào? Hỏi mình nhé 📚",
  "/vocabulary": "Cần giải thích một từ? ✍️",
  "/progress": "Muốn mình gợi ý cách tiến bộ nhanh hơn? 📈",
  "/account": "Cần giúp gì về IELTS? Hỏi mình nhé 👋",
};

/** Home has its own "Hỏi IELTS AI Tutor" card, so the floating owl would only cover it. */
const HIDDEN_ON = new Set(["/"]);

/**
 * The AI Tutor mascot, floating above the tab bar on every tab but Home: there before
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
  const bottom = TAB_BAR_CONTENT_HEIGHT + insets.bottom;
  if (HIDDEN_ON.has(pathname)) return null;

  return (
    <View pointerEvents="box-none" style={[styles.root, { bottom }]}>
      {bubbleFor === pathname ? (
        <Pressable onPress={open} style={styles.bubble} accessibilityRole="button" accessibilityLabel="Mở IELTS AI Tutor">
          <Text style={styles.bubbleText}>{GREETING[pathname] ?? GREETING["/account"]}</Text>
          <Text style={styles.bubbleHint}>Chạm để hỏi</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Mở IELTS AI Tutor" style={styles.owl}>
        <Owl size={58} />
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
});
