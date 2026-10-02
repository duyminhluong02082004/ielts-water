import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AccountProvider } from "../lib/account";
import { colors } from "../lib/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AccountProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.tint } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen
            name="tutor"
            options={{ presentation: "modal", headerShown: true, title: "IELTS AI Tutor", headerTintColor: colors.text }}
          />
        </Stack>
      </AccountProvider>
    </SafeAreaProvider>
  );
}
