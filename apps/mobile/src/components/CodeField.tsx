import { useEffect, useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { colors, radius } from "../lib/theme";

/**
 * ACC-09 — the 6-digit emailed code. One field (not six boxes): it pastes,
 * autofills (`one-time-code` / `sms-otp`) and reads as a single value.
 */
export function CodeField({ value, onChange, onComplete }: { value: string; onChange: (value: string) => void; onComplete?: () => void }) {
  return (
    <TextInput
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 6))}
      onSubmitEditing={onComplete}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="••••••"
      placeholderTextColor={colors.textFaint}
      accessibilityLabel="Mã gồm 6 chữ số"
      style={styles.input}
    />
  );
}

/** Counts down once a second from `seconds`; `restart()` starts it again. */
export function useCooldown(initialSeconds: number) {
  const [left, setLeft] = useState(initialSeconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return { left, restart: (seconds: number) => setLeft(seconds) };
}

const styles = StyleSheet.create({
  input: {
    minHeight: 60,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    textAlign: "center",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 10,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
});
