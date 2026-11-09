import { router, Stack, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Socket } from "socket.io-client";
import { HowItWorks, MatchView, ModeCards, RankCard, RecentMatches, ResultView, SearchingCard } from "../../components/arena";
import { Icon } from "../../components/Icon";
import { Notice } from "../../components/ui";
import { useAccount, displayNameOf } from "../../lib/account";
import {
  arenaErrorText,
  connectArena,
  getLive,
  getMyArena,
  type Ack,
  type ArenaMode,
  type LiveQuestion,
  type MatchEnd,
  type MatchSnapshot,
  type MyArena,
  type Reveal,
} from "../../lib/arena";
import { confirmAction } from "../../lib/confirm";
import { colors, radius, space, type } from "../../lib/theme";

type View_ =
  | { kind: "lobby" }
  | { kind: "searching"; mode: ArenaMode; since: number }
  | { kind: "match"; match: MatchSnapshot }
  | { kind: "result"; end: MatchEnd; players: MatchSnapshot["players"]; me: string };

/**
 * MOB-11 — the Arena on the app: lobby, queue, live match and result on one
 * screen held together by one socket, as on the website. The server runs the
 * clock; the app shows it and sends the learner's choices. Leaving mid-match
 * is the server's rule: a ranked match is a forfeit (so we ask first), and a
 * ranked player who is simply away is forfeited after 20 seconds.
 */
export default function ArenaScreen() {
  const { state: account } = useAccount();
  const navigation = useNavigation();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View_>({ kind: "lobby" });
  const [question, setQuestion] = useState<LiveQuestion | null>(null);
  const [myChoice, setMyChoice] = useState<number | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [answeredBy, setAnsweredBy] = useState<Set<string>>(new Set());
  const [away, setAway] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [me, setMe] = useState<MyArena | null>(null);
  const [live, setLive] = useState<{ waiting: Record<ArenaMode, number>; playing: number } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const activeMatch = useRef<MatchSnapshot | null>(null);
  const leaving = useRef(false);
  const viewKind = useRef<string>("lobby");

  const refreshMe = useCallback(async () => {
    const result = await getMyArena();
    if (result.ok) setMe(result.data);
  }, []);

  useEffect(() => {
    viewKind.current = view.kind;
    activeMatch.current = view.kind === "match" ? view.match : null;
  }, [view]);

  useEffect(() => {
    let alive = true;
    void getMyArena().then((result) => {
      if (alive && result.ok) setMe(result.data);
    });
    const socket = connectArena();
    socketRef.current = socket;

    const startMatch = (match: MatchSnapshot) => {
      setView({ kind: "match", match });
      setQuestion(match.question);
      setMyChoice(match.answeredIndex !== null ? -1 : null);
      setReveal(null);
      setAnsweredBy(new Set());
      setAway(null);
    };

    // After a (re)connect the server is the truth: arena:ready is followed by match:state only when
    // a match is still live. A match or a search the server no longer knows about (forfeited or
    // dequeued while the app slept) goes back to the lobby; match:state then restores a live match.
    socket.on("arena:ready", () => {
      setConnected(true);
      setError(null);
      const kind = viewKind.current;
      if (kind === "match") {
        setView({ kind: "lobby" });
        setQuestion(null);
        setReveal(null);
        setAway(null);
      } else if (kind === "searching") {
        setView({ kind: "lobby" });
        setError("Kết nối bị ngắt nên việc tìm đối thủ đã dừng. Bấm Đấu xếp hạng để tìm lại.");
      }
      if (kind === "match" || kind === "searching") void getMyArena().then((result) => {
        if (alive && result.ok) setMe(result.data);
      });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("arena:error", (payload: { code?: string }) => setError(arenaErrorText(payload.code ?? "")));
    socket.on("connect_error", () => setError("Không kết nối được Arena. Kiểm tra mạng rồi thử lại."));
    socket.on("match:found", startMatch);
    socket.on("match:state", startMatch);
    socket.on("match:question", (payload: LiveQuestion) => {
      setQuestion(payload);
      setMyChoice(null);
      setReveal(null);
      setAnsweredBy(new Set());
      setView((current) => (current.kind === "match" ? { kind: "match", match: { ...current.match, phase: "question", phaseEndsAt: payload.closesAt } } : current));
    });
    socket.on("match:answered", (payload: { userId: string }) => setAnsweredBy((current) => new Set(current).add(payload.userId)));
    socket.on("match:reveal", (payload: Reveal) => {
      setReveal(payload);
      setView((current) =>
        current.kind === "match"
          ? {
              kind: "match",
              match: { ...current.match, phase: "reveal", players: current.match.players.map((player) => ({ ...player, score: payload.players.find((entry) => entry.id === player.id)?.score ?? player.score })) },
            }
          : current,
      );
    });
    socket.on("match:opponent-away", (payload: { userId: string }) => setAway(payload.userId));
    socket.on("match:opponent-back", () => setAway(null));
    socket.on("match:end", (payload: MatchEnd) => {
      setView((current) => (current.kind === "match" ? { kind: "result", end: payload, players: current.match.players, me: current.match.me } : current));
      setQuestion(null);
      if (alive) void refreshMe();
    });
    socket.on("match:closed", () => {
      setView({ kind: "lobby" });
      setQuestion(null);
    });

    // A phone puts the app to sleep and its connection with it: reconnect on return, and the
    // server resumes a live match (match:state) as it does for a browser tab that reconnects.
    const appState = AppState.addEventListener("change", (next) => {
      if (next === "active" && !socket.connected) socket.connect();
    });
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      alive = false;
      appState.remove();
      clearInterval(tick);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshMe]);

  const inLobby = view.kind === "lobby" || view.kind === "searching";
  useEffect(() => {
    if (!inLobby) return;
    let cancelled = false;
    const load = () =>
      void getLive().then((result) => {
        if (!cancelled && result.ok) setLive(result.data);
      });
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [inLobby]);

  const send = useCallback(async (event: string, payload?: unknown): Promise<Ack> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return { ok: false, code: "OFFLINE", message: "" };
    try {
      return (await socket.timeout(8000).emitWithAck(event, payload)) as Ack;
    } catch {
      return { ok: false, code: "TIMEOUT", message: "" };
    }
  }, []);

  const findOpponent = async (mode: ArenaMode) => {
    setError(null);
    const ack = await send("queue:join", { mode });
    if (!ack.ok) setError(arenaErrorText(ack.code));
    else if (ack.status === "queued") setView({ kind: "searching", mode, since: Date.now() });
  };

  const practice = async (mode: ArenaMode) => {
    setError(null);
    await send("queue:leave");
    const ack = await send("practice:start", { mode });
    if (!ack.ok) setError(arenaErrorText(ack.code));
  };

  const cancelSearch = async () => {
    await send("queue:leave");
    setView({ kind: "lobby" });
  };

  const choose = async (choice: number) => {
    if (view.kind !== "match" || !question || myChoice !== null || reveal) return;
    setMyChoice(choice);
    const ack = await send("match:answer", { matchId: view.match.matchId, index: question.index, choice });
    if (!ack.ok || ack.accepted === false) setMyChoice(-1);
  };

  const forfeit = useCallback(
    async (match: MatchSnapshot) => {
      const ack = await send("match:forfeit", { matchId: match.matchId });
      // The server no longer has this match (already forfeited or over): do not stay stuck on it.
      if (!ack.ok) {
        setView({ kind: "lobby" });
        setQuestion(null);
        void getMyArena().then((result) => {
          if (result.ok) setMe(result.data);
        });
      }
    },
    [send],
  );

  const leave = () => {
    if (view.kind !== "match") return;
    const match = view.match;
    if (match.players.length > 1) {
      confirmAction({ title: "Rời trận bây giờ?", message: "Rời trận sẽ bị tính là thua.", confirmLabel: "Rời trận", destructive: true }, () => void forfeit(match));
    } else void forfeit(match);
  };

  // Going back mid-match (the header, the swipe, the phone's back key) asks first.
  useEffect(() => {
    return navigation.addListener("beforeRemove", (event) => {
      const match = activeMatch.current;
      if (!match || leaving.current) return;
      event.preventDefault();
      confirmAction(
        { title: "Đang trong trận", message: match.players.length > 1 ? "Rời trận bây giờ sẽ bị tính là thua." : "Rời khỏi luyện tập?", confirmLabel: "Rời trận", destructive: true },
        () => {
          leaving.current = true;
          void forfeit(match).finally(() => navigation.dispatch(event.data.action));
        },
      );
    });
  }, [navigation, forfeit]);

  const name = account.status === "signed-in" ? displayNameOf(account.account) : "Bạn";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.tint }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        view.kind === "lobby" ? (
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.brand}
            onRefresh={async () => {
              setRefreshing(true);
              await refreshMe();
              setRefreshing(false);
            }}
          />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: "Arena", gestureEnabled: view.kind !== "match" }} />
      {view.kind === "match" ? (
        <MatchView match={view.match} question={question} myChoice={myChoice} reveal={reveal} answeredBy={answeredBy} away={away} now={now} onChoose={choose} onLeave={leave} />
      ) : view.kind === "result" ? (
        <ResultView end={view.end} players={view.players} me={view.me} onAgain={() => setView({ kind: "lobby" })} />
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <Text style={type.eyebrow}>IELTS Arena</Text>
            <Text style={type.title}>Đấu từ vựng 1v1</Text>
            <Text style={type.body}>10 câu · 15 giây mỗi câu · đúng và nhanh hơn đối thủ để thắng, rồi leo bảng xếp hạng Elo.</Text>
          </View>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <RankCard me={me} name={name} />
          <Text style={styles.live}>
            <Text style={{ color: colors.success }}>● </Text>
            {live
              ? `${live.waiting.VOCAB_DUEL + live.waiting.GAP_FILL > 0 ? `${live.waiting.VOCAB_DUEL + live.waiting.GAP_FILL} người đang tìm trận` : "Chưa có ai đang chờ — vào trước, người sau sẽ ghép với bạn"}${live.playing > 0 ? ` · ${live.playing} người đang thi đấu` : ""}`
              : "Đang xem ai đang online…"}
          </Text>
          {view.kind === "searching" ? (
            <SearchingCard mode={view.mode} seconds={Math.max(0, Math.floor((now - view.since) / 1000))} onCancel={cancelSearch} onPractice={() => practice(view.mode)} />
          ) : (
            <ModeCards connected={connected} waiting={live?.waiting ?? null} onRanked={findOpponent} onPractice={practice} />
          )}
          <Pressable accessibilityRole="button" onPress={() => router.push("/arena/leaderboard")} style={styles.board}>
            <Icon name="trophy" size={20} color={colors.brandStrong} />
            <Text style={styles.boardText}>Bảng xếp hạng</Text>
            <Icon name="chevronRight" size={18} color={colors.textFaint} />
          </Pressable>
          <RecentMatches me={me} />
          <HowItWorks />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  live: { fontSize: 13, color: colors.textMuted },
  board: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  boardText: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.brandInk },
});
