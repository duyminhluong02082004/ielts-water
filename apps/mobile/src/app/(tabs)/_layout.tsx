import { Redirect, Tabs } from "expo-router";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../components/Icon";
import { BrandLoading } from "../../components/BrandMark";
import { TutorFab } from "../../components/TutorFab";
import { Button, Notice, Screen } from "../../components/ui";
import { useAccount } from "../../lib/account";
import { API_BASE_URL } from "../../lib/api";
import { isHeldAtPlacement } from "../../lib/learnerRules";
import { colors, TAB_BAR_CONTENT_HEIGHT } from "../../lib/theme";

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Trang chủ", icon: "home" },
  { name: "practice", title: "Luyện tập", icon: "practice" },
  { name: "vocabulary", title: "Từ vựng", icon: "vocabulary" },
  { name: "community", title: "Cộng đồng", icon: "community" },
  { name: "progress", title: "Tiến độ", icon: "progress" },
  { name: "account", title: "Tài khoản", icon: "user" },
];

export default function TabsLayout() {
  const { state, refresh } = useAccount();
  const insets = useSafeAreaInsets();

  if (state.status === "loading") return <BrandLoading />;
  if (state.status === "offline") {
    return (
      <Screen>
        <Notice tone="danger">{`Không kết nối được máy chủ (${API_BASE_URL}). Kiểm tra mạng, hoặc máy chủ đang tắt.`}</Notice>
        <Button label="Thử lại" onPress={() => void refresh()} />
      </Screen>
    );
  }
  if (state.status === "signed-out") return <Redirect href="/login" />;
  // PLAN-01b: the entry test is owed — no tabs (and no tutor owl) until it is done.
  if (isHeldAtPlacement(state.account)) return <Redirect href="/placement" />;

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.brandStrong,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.borderCyan, height: TAB_BAR_CONTENT_HEIGHT + insets.bottom, paddingBottom: insets.bottom },
          tabBarItemStyle: { paddingHorizontal: 0 },
          sceneStyle: { backgroundColor: colors.tint },
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ color }) => <Icon name={tab.icon} color={String(color)} size={22} />,
              // Six tabs since SOC-03: the label shrinks to fit rather than cutting "Cộng đồng" short.
              tabBarLabel: ({ color }) => (
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 10.5, fontWeight: "600", color, letterSpacing: -0.2 }}>
                  {tab.title}
                </Text>
              ),
            }}
          />
        ))}
      </Tabs>
      <TutorFab />
    </View>
  );
}
