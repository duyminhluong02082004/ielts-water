import { Stack, useRootNavigationState, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AccountProvider, useAccount } from "../lib/account";
import { shouldRedirectToPlacement } from "../lib/learnerRules";
import { colors } from "../lib/theme";

// The launch screen (the "W" mark) stays up until the app knows who is signed in.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function HideSplashWhenReady() {
  const { state } = useAccount();
  useEffect(() => {
    if (state.status !== "loading") void SplashScreen.hideAsync().catch(() => undefined);
  }, [state.status]);
  return null;
}

/**
 * PLAN-01b on the app: a LEARNER who has not done the entry test is sent to it from every screen except the test
 * itself, the account settings and sign-in. Staff and signed-out visitors are never touched. (The tab bar holds the
 * same line for the first screen; this catches deep links and every other route.)
 */
function PlacementGate() {
  const { state } = useAccount();
  const router = useRouter();
  const segments = useSegments();
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const gated = state.status === "signed-in" && shouldRedirectToPlacement(state.account, segments);
  // The tab bar's own <Redirect> handles the (tabs) group; this covers every other route.
  const inTabs = segments[0] === "(tabs)";
  const where = segments.join("/");
  useEffect(() => {
    // `where` re-runs this after any navigation, so a replace that was blocked is tried again.
    if (gated && navigationReady && !inTabs) router.replace("/placement");
  }, [gated, navigationReady, inTabs, where, router]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AccountProvider>
        <HideSplashWhenReady />
        <PlacementGate />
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
          {/* MOB-13: the whole Listening test as a timed sitting. */}
          <Stack.Screen name="listening/exam/[slug]" options={{ headerShown: true, title: "Thi cả đề", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-06: Writing on the app. */}
          <Stack.Screen name="writing/index" options={{ headerShown: true, title: "Writing", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="writing/[slug]" options={{ headerShown: true, title: "Writing", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="writing/review/[attemptId]" options={{ headerShown: true, title: "Xem lại bài viết", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-07: Speaking on the app. */}
          <Stack.Screen name="speaking/index" options={{ headerShown: true, title: "Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/[slug]" options={{ headerShown: true, title: "Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/session/[attemptId]" options={{ headerShown: true, title: "Xem lại phần nói", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-14: the AI examiner mock test and Speaking history. */}
          <Stack.Screen name="speaking/mock/index" options={{ headerShown: true, title: "Thi thử Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/mock/[slug]" options={{ headerShown: true, title: "Thi với giám khảo AI", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="speaking/history" options={{ headerShown: true, title: "Lịch sử Speaking", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-08: the word book's word and review screens (the book itself is a tab). */}
          <Stack.Screen name="words/[id]" options={{ headerShown: true, title: "Từ vựng", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="words/review" options={{ headerShown: true, title: "Ôn từ vựng", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* SOC-03: the community's own screens (the feed is a tab). */}
          <Stack.Screen name="community/[postId]" options={{ headerShown: true, title: "Bài viết", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="community/compose" options={{ presentation: "modal", headerShown: true, title: "Đăng bài", headerTintColor: colors.text }} />
          <Stack.Screen name="community/achievements" options={{ headerShown: true, title: "Thành tích", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="community/users/[userId]" options={{ headerShown: true, title: "Hồ sơ", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-11: Arena and the tutor marketplace (learner side). */}
          <Stack.Screen name="arena/index" options={{ headerShown: true, title: "Arena", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="arena/leaderboard" options={{ headerShown: true, title: "Bảng xếp hạng", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="arena/matches/[matchId]" options={{ headerShown: true, title: "Xem lại trận", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="tutors/index" options={{ headerShown: true, title: "Tìm tutor", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="tutors/[profileId]" options={{ headerShown: true, title: "Tutor", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="tutors/bookings" options={{ headerShown: true, title: "Buổi học của tôi", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-19: the entry test, and Premium. */}
          <Stack.Screen name="placement" options={{ headerShown: true, title: "Kiểm tra đầu vào", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="premium" options={{ headerShown: true, title: "Premium", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          {/* MOB-15: account settings (password, sessions, leaving). */}
          <Stack.Screen name="settings" options={{ headerShown: true, title: "Cài đặt tài khoản", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="insights" options={{ headerShown: true, title: "Phân tích lỗi sai", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="history" options={{ headerShown: true, title: "Lịch sử bài làm", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen name="notifications" options={{ headerShown: true, title: "Thông báo", headerTintColor: colors.text, headerBackTitle: "Quay lại" }} />
          <Stack.Screen
            name="tutor"
            options={{ presentation: "modal", headerShown: true, title: "IELTS AI Tutor", headerTintColor: colors.text }}
          />
        </Stack>
      </AccountProvider>
    </SafeAreaProvider>
  );
}
