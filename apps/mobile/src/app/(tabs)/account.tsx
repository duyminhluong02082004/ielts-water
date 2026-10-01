import * as Linking from "expo-linking";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { Button, Card, Eyebrow, Screen } from "../../components/ui";
import { displayNameOf, useAccount } from "../../lib/account";
import { WEB_BASE_URL } from "../../lib/api";
import { colors, space, type } from "../../lib/theme";

export default function AccountScreen() {
  const { state, signOut } = useAccount();
  const [signingOut, setSigningOut] = useState(false);
  if (state.status !== "signed-in") return null;
  const { account } = state;
  const name = displayNameOf(account);

  return (
    <Screen>
      <View style={{ gap: 4, paddingTop: space.sm }}>
        <Eyebrow>Tài khoản</Eyebrow>
        <Text style={type.title}>Hồ sơ của bạn</Text>
      </View>
      <Card style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>{name}</Text>
          <Text style={type.small}>{account.email}</Text>
          <Text style={type.small}>Tham gia {new Date(account.createdAt).toLocaleDateString("vi-VN")}</Text>
        </View>
      </Card>
      <Card>
        <Text style={type.heading}>Cài đặt tài khoản</Text>
        <Text style={type.body}>Đổi tên, đổi mật khẩu, xem các phiên đăng nhập hoặc xoá tài khoản trên web.</Text>
        <Button
          label="Mở cài đặt trên web"
          variant="secondary"
          icon={<Icon name="external" size={18} color={colors.brandStrong} />}
          onPress={() => void Linking.openURL(`${WEB_BASE_URL}/account`)}
        />
      </Card>
      <Button
        label="Đăng xuất"
        variant="ghost"
        loading={signingOut}
        icon={<Icon name="signOut" size={18} color={colors.brandStrong} />}
        onPress={async () => {
          setSigningOut(true);
          await signOut();
          setSigningOut(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: space.md },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandSoft, borderWidth: 1.5, borderColor: colors.brandSoftBorder, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 22, fontWeight: "800", color: colors.brandStrong },
});
