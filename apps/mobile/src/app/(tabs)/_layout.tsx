import { Redirect, Tabs } from "expo-router";
import { View } from "react-native";
import { Icon, type IconName } from "../../components/Icon";
import { TutorFab } from "../../components/TutorFab";
import { Button, Loading, Notice, Screen } from "../../components/ui";
import { useAccount } from "../../lib/account";
import { API_BASE_URL } from "../../lib/api";
import { colors } from "../../lib/theme";

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Trang chủ", icon: "home" },
  { name: "practice", title: "Luyện tập", icon: "practice" },
  { name: "vocabulary", title: "Từ vựng", icon: "vocabulary" },
  { name: "progress", title: "Tiến độ", icon: "progress" },
  { name: "account", title: "Tài khoản", icon: "user" },
];

export default function TabsLayout() {
  const { state, refresh } = useAccount();

  if (state.status === "loading") {
    return (
      <Screen>
        <Loading label="Đang mở IELTS Water…" />
      </Screen>
    );
  }
  if (state.status === "offline") {
    return (
      <Screen>
        <Notice tone="danger">{`Không kết nối được máy chủ (${API_BASE_URL}). Kiểm tra mạng, hoặc máy chủ đang tắt.`}</Notice>
        <Button label="Thử lại" onPress={() => void refresh()} />
      </Screen>
    );
  }
  if (state.status === "signed-out") return <Redirect href="/login" />;

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.brandStrong,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.borderCyan, height: 64 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          sceneStyle: { backgroundColor: colors.tint },
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{ title: tab.title, tabBarIcon: ({ color }) => <Icon name={tab.icon} color={String(color)} size={22} /> }}
          />
        ))}
      </Tabs>
      <TutorFab />
    </View>
  );
}
