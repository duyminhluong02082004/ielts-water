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
          {/* MOB-04: Reading on the app. */}
          <Stack.Screen name="reading/index" options={{ headerShown: true, title: "Reading", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="reading/[slug]" options={{ headerShown: true, title: "Reading", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-05: Listening on the app. */}
          <Stack.Screen name="listening/index" options={{ headerShown: true, title: "Listening", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="listening/[slug]" options={{ headerShown: true, title: "Listening", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-06: Writing on the app. */}
          <Stack.Screen name="writing/index" options={{ headerShown: true, title: "Writing", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="writing/[slug]" options={{ headerShown: true, title: "Writing", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="writing/review/[attemptId]" options={{ headerShown: true, title: "Xem lại bài viết", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-07: Speaking on the app. */}
          <Stack.Screen name="speaking/index" options={{ headerShown: true, title: "Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/[slug]" options={{ headerShown: true, title: "Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/session/[attemptId]" options={{ headerShown: true, title: "Xem lại phần nói", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-08: the word book's word and review screens (the book itself is a tab). */}
          <Stack.Screen name="words/[id]" options={{ headerShown: true, title: "Từ vựng", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="words/review" options={{ headerShown: true, title: "Ôn từ vựng", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen
            name="tutor"
            options={{ presentation: "modal", headerShown: true, title: "IELTS AI Tutor", headerTintColor: colors.text }}
          />
        </Stack>
      </AccountProvider>
    </SafeAreaProvider>
  );
}
