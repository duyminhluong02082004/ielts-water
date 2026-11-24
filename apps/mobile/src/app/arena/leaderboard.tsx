import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { AuthorAvatar } from "../../components/community";
import { Button, Loading, Notice } from "../../components/ui";
import { useAccount } from "../../lib/account";
import { getLeaderboard, tierFor, type LeaderboardEntry } from "../../lib/arena";
import { colors, radius, space, type } from "../../lib/theme";

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: LeaderboardEntry[]; total: number; pageSize: number };

const MEDALS = ["🥇", "🥈", "🥉"];

/** LDR-01 on the app — one global board, by Elo from rated Arena matches. */
export default function LeaderboardScreen() {
  const { state: account } = useAccount();
  const myId = account.status === "signed-in" ? account.account.id : null;
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((result: Awaited<ReturnType<typeof getLeaderboard>>) => {
    setState(result.ok ? { kind: "ready", items: result.data.items, total: result.data.total, pageSize: result.data.pageSize } : { kind: "error" });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getLeaderboard(page).then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [page, apply]);

  const pages = state.kind === "ready" ? Math.max(1, Math.ceil(state.total / state.pageSize)) : 1;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.tint }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.brand}
          onRefresh={async () => {
            setRefreshing(true);
            apply(await getLeaderboard(page));
            setRefreshing(false);
          }}
        />
      }
    >
      <Stack.Screen options={{ title: "Bảng xếp hạng" }} />
      <Text style={type.body}>Elo chỉ thay đổi qua các trận xếp hạng trong IELTS Arena, do máy chủ tính sau mỗi trận. Người chơi dưới 10 trận đang ở mức tạm tính.</Text>
      {state.kind === "loading" ? <Loading /> : null}
      {state.kind === "error" ? <Notice tone="danger">Không tải được bảng xếp hạng. Kéo xuống để thử lại.</Notice> : null}
      {state.kind === "ready" && state.items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={type.heading}>Chưa có ai trên bảng</Text>
          <Text style={[type.body, { textAlign: "center" }]}>Chưa có ai chơi trận xếp hạng. Hãy là người đầu tiên!</Text>
          <Button label="Vào Arena" onPress={() => router.replace("/arena")} />
        </View>
      ) : null}
      {state.kind === "ready"
        ? state.items.map((entry) => {
            const tier = tierFor(entry.rating);
            const mine = entry.player.id === myId;
            return (
              <Pressable
                key={entry.player.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/community/users/[userId]", params: { userId: entry.player.id } })}
                style={[styles.row, mine && styles.rowMine]}
              >
                <Text style={styles.rank}>{entry.rank <= 3 ? MEDALS[entry.rank - 1] : entry.rank}</Text>
                <AuthorAvatar author={entry.player} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {entry.player.displayName}
                    {mine ? " · Bạn" : ""}
                  </Text>
                  <Text style={type.small}>
                    {tier.name} · {entry.wins} thắng · {entry.losses} thua · {entry.draws} hoà
                  </Text>
                </View>
                <Text style={styles.elo}>
                  {entry.rating}
                  {entry.gamesPlayed < 10 ? <Text style={type.small}> ?</Text> : null}
                </Text>
              </Pressable>
            );
          })
        : null}
      {pages > 1 ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }}>
          <Button label="Trước" variant="secondary" disabled={page <= 1} onPress={() => setPage((value) => value - 1)} />
          <Text style={type.small}>
            Trang {page}/{pages}
          </Text>
          <Button label="Sau" variant="secondary" disabled={page >= pages} onPress={() => setPage((value) => value + 1)} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.sm },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  rowMine: { borderColor: colors.brandSoftBorder, backgroundColor: colors.brandSoft },
  rank: { width: 30, textAlign: "center", fontSize: 16, fontWeight: "800", color: colors.textMuted },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  elo: { fontSize: 18, fontWeight: "800", color: colors.brandStrong },
});
