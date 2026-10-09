import { useEffect, useState } from "react";
import { ActivityIndicator, Animated, StyleSheet, Text, View } from "react-native";
import { colors } from "../lib/theme";

/** The IELTS Water mark — the website's "W" tile. */
export function BrandMark({ size = 72 }: { size?: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.24 }]} accessibilityLabel="IELTS Water">
      <Text style={[styles.letter, { fontSize: size * 0.56 }]}>W</Text>
    </View>
  );
}

/** What the app shows while it opens: the mark gently bobbing, the name, and that it is working. */
export function BrandLoading({ label = "Đang mở IELTS Water…" }: { label?: string }) {
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(rise, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(rise, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [rise]);

  return (
    <View style={styles.screen}>
      <Animated.View style={{ transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <BrandMark size={88} />
      </Animated.View>
      <Text style={styles.name}>IELTS Water</Text>
      <ActivityIndicator color={colors.brand} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.brand,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  letter: { color: "#fff", fontWeight: "900", letterSpacing: -1 },
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: colors.tint },
  name: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: -0.3 },
  label: { fontSize: 13, color: colors.textFaint },
});
