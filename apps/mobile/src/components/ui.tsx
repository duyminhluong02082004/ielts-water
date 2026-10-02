import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, shadow, space, type } from "../lib/theme";

/** A scrolling page with the app's background and safe-area padding. */
export function Screen({ children, scroll = true, edges = ["top"] }: { children: ReactNode; scroll?: boolean; edges?: ("top" | "bottom")[] }) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style, tone = "plain" }: { children: ReactNode; style?: ViewStyle; tone?: "plain" | "brand" }) {
  return <View style={[styles.card, tone === "brand" && styles.cardBrand, style]}>{children}</View>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={type.eyebrow}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        variant === "primary" && styles.buttonPrimary,
        variant === "secondary" && styles.buttonSecondary,
        variant === "ghost" && styles.buttonGhost,
        inactive && { opacity: 0.55 },
        pressed && !inactive && { opacity: 0.85, transform: [{ scale: 0.99 }] },
      ]}
    >
      {loading ? <ActivityIndicator color={variant === "primary" ? "#fff" : colors.brandStrong} /> : icon}
      <Text style={[styles.buttonText, variant === "primary" ? { color: "#fff" } : { color: colors.brandStrong }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput placeholderTextColor={colors.textFaint} accessibilityLabel={label} {...input} style={[styles.input, error ? { borderColor: colors.danger } : null, input.style]} />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "danger" | "success" }) {
  const palette = tone === "danger" ? [colors.dangerSoft, colors.danger] : tone === "success" ? [colors.successSoft, colors.success] : [colors.brandSoft, colors.brandInk];
  return (
    <View style={[styles.notice, { backgroundColor: palette[0] }]}>
      <Text style={{ color: palette[1], fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function Loading({ label = "Đang tải…" }: { label?: string }) {
  return (
    <View style={{ paddingVertical: space.xl, alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={colors.brand} />
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.tint },
  content: { padding: space.md, paddingBottom: 120, gap: space.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderCyan, padding: space.md, gap: space.sm, ...shadow.card },
  cardBrand: { backgroundColor: colors.brandSoft, borderColor: colors.brandSoftBorder },
  button: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonPrimary: { backgroundColor: colors.brand },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brandSoftBorder },
  buttonGhost: { backgroundColor: "transparent" },
  buttonText: { fontSize: 15, fontWeight: "700" },
  fieldLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  fieldError: { fontSize: 13, color: colors.danger },
  notice: { borderRadius: radius.md, padding: space.sm },
});
