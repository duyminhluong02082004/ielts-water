import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { displayNameOf, type Account } from "../lib/account";
import { loadAvatar } from "../lib/avatar";
import { colors } from "../lib/theme";

/** The learner's profile picture — the same one as on the website — or their initial. */
export function Avatar({ account, size = 56 }: { account: Account; size?: number }) {
  const [loaded, setLoaded] = useState<{ url: string; data: string } | null>(null);

  useEffect(() => {
    if (!account.avatarUrl) return;
    let cancelled = false;
    const url = account.avatarUrl;
    void loadAvatar(url).then((data) => {
      if (!cancelled && data) setLoaded({ url, data });
    });
    return () => {
      cancelled = true;
    };
  }, [account.avatarUrl]);

  const round = { width: size, height: size, borderRadius: size / 2 };
  if (account.avatarUrl && loaded?.url === account.avatarUrl) {
    return <Image source={{ uri: loaded.data }} style={[round, styles.image]} accessibilityLabel="Ảnh đại diện" />;
  }
  return (
    <View style={[round, styles.initial]}>
      <Text style={[styles.letter, { fontSize: size * 0.4 }]}>{displayNameOf(account).charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: colors.brandSoft },
  initial: { backgroundColor: colors.brandSoft, borderWidth: 1.5, borderColor: colors.brandSoftBorder, alignItems: "center", justifyContent: "center" },
  letter: { fontWeight: "800", color: colors.brandStrong },
});
