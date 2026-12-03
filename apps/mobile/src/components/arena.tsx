import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AuthorAvatar } from "./community";
import { Button, Card } from "./ui";
import {
  decisionLine,
  MODE_LABELS,
  RESULT_TEXT,
  ROUND_MS,
  seconds,
  tierFor,
  type ArenaMode,
  type LiveQuestion,
  type MatchEnd,
  type MatchResult,
  type MatchSnapshot,
  type MyArena,
  type Reveal,
  type Tally,
} from "../lib/arena";
import { colors, radius, space, type } from "../lib/theme";

type Scored = MatchSnapshot["players"][number];
const MODES = Object.keys(MODE_LABELS) as ArenaMode[];

export function ResultBadge({ result, voided = false }: { result: MatchResult | null; voided?: boolean }) {
  const tone = result === "WIN" ? [colors.successSoft, colors.success] : result === "LOSS" ? [colors.dangerSoft, colors.danger] : ["#f1f5f9", colors.textMuted];
  return (
    <View style={[styles.badge, { backgroundColor: tone[0] }]}>
      <Text style={{ fontSize: 12, fontWeight: "800", color: tone[1] }}>{voided ? "Không tính xếp hạng" : result === "WIN" ? "Thắng" : result === "LOSS" ? "Thua" : result === "DRAW" ? "Hoà" : "Luyện tập"}</Text>
    </View>
  );
}

export function DeltaText({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  return <Text style={{ fontWeight: "800", color: delta >= 0 ? colors.success : colors.danger }}>{delta >= 0 ? `+${delta}` : delta}</Text>;
}

/** The learner's tier, rating and record: the top of the lobby. */
export function RankCard({ me, name }: { me: MyArena | null; name: string }) {
  const rating = me?.rating ?? 1200;
  const tier = tierFor(rating);
  const toNext = tier.next ? tier.next - rating : null;
  const progress = tier.next ? Math.min(100, Math.max(4, ((rating - tier.min) / (tier.next - tier.min)) * 100)) : 100;
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={[styles.tierBadge, { borderColor: tier.color }]}>
          <Text style={{ fontSize: 12, fontWeight: "800", color: tier.color }}>{tier.name}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.small} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.rating}>
            {rating}
            <Text style={type.small}> Elo{me?.provisional ? " · tạm tính" : ""}</Text>
          </Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress}%`, backgroundColor: tier.color }]} />
      </View>
      <Text style={type.small}>{toNext ? `Còn ${toNext} Elo để lên hạng tiếp` : "Hạng cao nhất"}</Text>
      <View style={styles.stats}>
        <Stat value={me?.rank ? `#${me.rank}` : "—"} label="hạng" />
        <Stat value={String(me?.wins ?? 0)} label="thắng" />
        <Stat value={String(me?.gamesPlayed ?? 0)} label="trận" />
      </View>
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text }}>{value}</Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

export function RecentMatches({ me }: { me: MyArena | null }) {
  if (!me || me.recent.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.heading}>Trận gần đây</Text>
      {me.recent.map((match) => (
        <Pressable key={match.matchId} accessibilityRole="button" onPress={() => router.push({ pathname: "/arena/matches/[matchId]", params: { matchId: match.matchId } })} style={styles.recent}>
          <ResultBadge result={match.result} voided={match.endReason === "no_answers"} />
          <View style={{ flex: 1 }}>
            <Text style={styles.recentTitle} numberOfLines={2}>
              {match.opponent ? `vs ${match.opponent.displayName}` : "Luyện tập"} · {match.score} điểm
            </Text>
            <Text style={type.small}>
              {MODE_LABELS[match.mode].title}
              {match.endedAt ? ` · ${new Date(match.endedAt).toLocaleDateString("vi-VN")}` : ""}
            </Text>
          </View>
          <DeltaText delta={match.delta} />
          <Text style={styles.link}>Xem lại</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SearchingCard({ mode, seconds: waited, onCancel, onPractice }: { mode: ArenaMode; seconds: number; onCancel: () => void; onPractice: () => void }) {
  return (
    <Card tone="brand" style={{ alignItems: "center", gap: space.sm, paddingVertical: space.lg }}>
      <Text style={{ fontSize: 34 }}>🔎</Text>
      <Text style={type.heading}>Đang tìm đối thủ · {MODE_LABELS[mode].title}</Text>
      <Text style={[type.body, { textAlign: "center" }]}>{waited} giây · Chưa có ai? Luyện tập trong lúc chờ, hoặc rủ một người bạn vào cùng chế độ.</Text>
      <View style={{ alignSelf: "stretch", gap: space.xs }}>
        <Button label="Luyện tập một mình" onPress={onPractice} />
        <Button label="Huỷ tìm" variant="secondary" onPress={onCancel} />
      </View>
    </Card>
  );
}

export function ModeCards({ connected, waiting, onRanked, onPractice }: { connected: boolean; waiting: Record<ArenaMode, number> | null; onRanked: (mode: ArenaMode) => void; onPractice: (mode: ArenaMode) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      {MODES.map((mode) => (
        <Card key={mode}>
          <Text style={type.heading}>{MODE_LABELS[mode].title}</Text>
          <Text style={type.body}>{MODE_LABELS[mode].description}</Text>
          {waiting && waiting[mode] > 0 ? <Text style={{ color: colors.success, fontWeight: "700", fontSize: 13 }}>● {waiting[mode]} người đang chờ</Text> : null}
          <View style={{ gap: space.xs, marginTop: 4 }}>
            <Button label={connected ? "Đấu xếp hạng" : "Đang kết nối…"} disabled={!connected} onPress={() => onRanked(mode)} />
            <Button label="Luyện tập (không tính Elo)" variant="secondary" disabled={!connected} onPress={() => onPractice(mode)} />
          </View>
        </Card>
      ))}
    </View>
  );
}

export function HowItWorks() {
  const steps = [
    ["Ghép đối thủ", "Người có Elo gần bạn nhất; chờ càng lâu, phạm vi càng rộng."],
    ["10 câu, 15 giây", "Ai đúng nhiều câu hơn thắng. Bằng nhau thì ai trả lời các câu đúng nhanh hơn thắng."],
    ["Lên hạng", "Thắng trận xếp hạng để tăng Elo, xem lại từng câu sau trận."],
  ];
  return (
    <Card tone="brand">
      {steps.map(([title, text], index) => (
        <View key={title} style={{ gap: 2 }}>
          <Text style={{ fontWeight: "800", color: colors.brandInk }}>
            {index + 1}. {title}
          </Text>
          <Text style={type.small}>{text}</Text>
        </View>
      ))}
    </Card>
  );
}

function PlayerBox({ player, answered }: { player: Scored; answered: boolean }) {
  return (
    <View style={styles.player}>
      <AuthorAvatar author={player} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={styles.playerName} numberOfLines={1}>
          {player.displayName}
        </Text>
        <Text style={type.small}>
          Elo {player.rating}
          {answered ? " · ✓ đã trả lời" : ""}
        </Text>
      </View>
      <Text style={styles.playerScore}>{player.score}</Text>
    </View>
  );
}

export function MatchView({
  match,
  question,
  myChoice,
  reveal,
  answeredBy,
  away,
  now,
  onChoose,
  onLeave,
}: {
  match: MatchSnapshot;
  question: LiveQuestion | null;
  myChoice: number | null;
  reveal: Reveal | null;
  answeredBy: Set<string>;
  away: string | null;
  now: number;
  onChoose: (choice: number) => void;
  onLeave: () => void;
}) {
  const mine = match.players.find((player) => player.id === match.me) ?? match.players[0];
  const theirs = match.players.find((player) => player.id !== match.me);
  const countdown = match.phase === "countdown" || !question;
  const remaining = question && !reveal ? Math.max(0, question.closesAt - now) : 0;
  const share = Math.min(100, (remaining / ROUND_MS) * 100);

  return (
    <View style={{ gap: space.md }}>
      {countdown ? (
        <Card style={{ alignItems: "center", gap: space.md, paddingVertical: space.lg }}>
          <Text style={type.eyebrow}>Sắp bắt đầu</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around", alignSelf: "stretch" }}>
            <View style={styles.side}>
              <AuthorAvatar author={mine} size={64} />
              <Text style={styles.playerName} numberOfLines={1}>
                {mine.displayName}
              </Text>
              <Text style={type.small}>Elo {mine.rating}</Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontWeight: "800", color: colors.textFaint }}>VS</Text>
              <Text style={styles.count}>{Math.max(1, Math.ceil((match.phaseEndsAt - now) / 1000))}</Text>
            </View>
            <View style={styles.side}>
              {theirs ? <AuthorAvatar author={theirs} size={64} /> : <Text style={{ fontSize: 44 }}>🎯</Text>}
              <Text style={styles.playerName} numberOfLines={1}>
                {theirs ? theirs.displayName : "Luyện tập"}
              </Text>
              <Text style={type.small}>{theirs ? `Elo ${theirs.rating}` : "Không tính Elo"}</Text>
            </View>
          </View>
        </Card>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <PlayerBox player={mine} answered={answeredBy.has(mine.id)} />
            {theirs ? <PlayerBox player={theirs} answered={answeredBy.has(theirs.id)} /> : <Text style={type.small}>Luyện tập một mình</Text>}
          </View>
          {away && away !== match.me ? (
            <View style={styles.away}>
              <Text style={{ color: "#9a3412", fontSize: 14 }}>Đối thủ mất kết nối. Nếu không quay lại trong 20 giây, bạn thắng.</Text>
            </View>
          ) : null}
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={type.eyebrow}>
                Câu {question.index + 1}/{question.total} · {MODE_LABELS[match.mode].title}
              </Text>
              <Text style={[type.small, { fontWeight: "700" }]}>{reveal ? "Đáp án" : `${Math.ceil(remaining / 1000)} giây`}</Text>
            </View>
            <View style={styles.timerTrack}>
              <View style={[styles.timerFill, { width: `${reveal ? 0 : share}%`, backgroundColor: remaining < 5000 ? colors.danger : colors.brand }]} />
            </View>
            <Text style={styles.prompt}>{question.prompt}</Text>
            <View style={{ gap: space.xs }}>
              {question.options.map((option, index) => {
                const right = reveal && index === reveal.answer;
                const wrong = reveal && index === myChoice && index !== reveal.answer;
                const chosen = !reveal && index === myChoice;
                return (
                  <Pressable
                    key={`${question.index}-${index}`}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: myChoice !== null || Boolean(reveal), selected: chosen }}
                    disabled={myChoice !== null || Boolean(reveal)}
                    onPress={() => onChoose(index)}
                    style={[styles.option, chosen && styles.optionChosen, right && styles.optionRight, wrong && styles.optionWrong]}
                  >
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
            {reveal ? <Text style={type.body}>{reveal.explanation}</Text> : myChoice !== null && match.players.length > 1 ? <Text style={type.small}>Đã chọn — chờ đối thủ…</Text> : null}
          </Card>
        </>
      )}
      <Text style={type.small}>{match.rated ? "Trận xếp hạng: kết quả thay đổi Elo." : match.players.length > 1 ? "Trận giao hữu: hai bạn đã đấu đủ số trận xếp hạng hôm nay." : "Luyện tập không tính Elo."}</Text>
      <Button label="Rời trận" variant="secondary" onPress={onLeave} />
    </View>
  );
}

function TallyColumn({ label, tally, total, winner }: { label: string; tally: Tally; total: number; winner: boolean }) {
  return (
    <View style={[styles.tally, winner && { borderColor: colors.success, backgroundColor: colors.successSoft }]}>
      <Text style={styles.playerName} numberOfLines={1}>
        {winner ? "👑 " : ""}
        {label}
      </Text>
      <Text style={{ fontSize: 24, fontWeight: "800", color: colors.text }}>
        {tally.correct}/{total}
      </Text>
      <Text style={type.small}>câu đúng</Text>
      <Text style={[type.small, { textAlign: "center" }]}>⏱ {seconds(tally.correctMs)} cho các câu đúng</Text>
      <Text style={{ fontWeight: "700", color: colors.textMuted }}>{tally.score} điểm</Text>
    </View>
  );
}

export function ResultView({ end, players, me, onAgain }: { end: MatchEnd; players: MatchSnapshot["players"]; me: string; onAgain: () => void }) {
  const mine = end.players.find((player) => player.id === me);
  const opponent = end.players.find((player) => player.id !== me);
  const opponentInfo = players.find((player) => player.id === opponent?.id);
  const result = mine?.result ?? null;
  const delta = mine && mine.ratingAfter !== null && mine.ratingBefore !== null ? mine.ratingAfter - mine.ratingBefore : null;
  const tone = result === "WIN" ? colors.success : result === "LOSS" ? colors.danger : colors.textMuted;

  return (
    <Card style={{ alignItems: "center", gap: space.sm }}>
      <Text style={type.eyebrow}>Kết thúc trận</Text>
      <Text style={{ fontSize: 30, fontWeight: "800", color: tone }}>{end.voided ? "Trận không tính xếp hạng" : result ? RESULT_TEXT[result] : "Hoàn thành luyện tập"}</Text>
      {end.voided ? <Text style={[type.small, { textAlign: "center" }]}>Trận không tính xếp hạng vì không ai trả lời câu nào. Elo của hai bạn không đổi và trận này không tính vào số trận xếp hạng hôm nay.</Text> : null}
      {end.reason === "forfeit" && !end.voided ? <Text style={type.small}>{end.forfeitedBy === me ? "Bạn đã rời trận." : "Đối thủ đã rời trận."}</Text> : null}
      <View style={{ flexDirection: "row", gap: space.sm, alignSelf: "stretch" }}>
        {mine ? <TallyColumn label="Bạn" tally={mine} total={end.total} winner={result === "WIN"} /> : null}
        {opponent && opponentInfo ? <TallyColumn label={opponentInfo.displayName} tally={opponent} total={end.total} winner={opponent.result === "WIN"} /> : null}
      </View>
      {mine && opponent && end.reason === "complete" && !end.voided ? <Text style={[type.small, { textAlign: "center" }]}>{decisionLine(mine, opponent, opponentInfo?.displayName ?? "Đối thủ")}</Text> : null}
      {delta !== null ? (
        <Text style={{ fontSize: 17, fontWeight: "800", color: delta >= 0 ? colors.success : colors.danger }}>
          Elo {mine?.ratingBefore} → {mine?.ratingAfter} ({delta >= 0 ? `+${delta}` : delta})
        </Text>
      ) : (
        <Text style={type.small}>{opponent ? "Trận giao hữu — Elo không đổi." : "Luyện tập không tính Elo."}</Text>
      )}
      <View style={{ alignSelf: "stretch", gap: space.xs }}>
        <Button label="Chơi tiếp" onPress={onAgain} />
        <Button label="Xem lại câu hỏi" variant="secondary" onPress={() => router.push({ pathname: "/arena/matches/[matchId]", params: { matchId: end.matchId } })} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  tierBadge: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  rating: { fontSize: 28, fontWeight: "800", color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: "#e2e8f0", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  stats: { flexDirection: "row", marginTop: 4 },
  recent: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  recentTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  link: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  player: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  playerName: { fontSize: 14, fontWeight: "800", color: colors.text },
  playerScore: { fontSize: 22, fontWeight: "800", color: colors.brandStrong },
  side: { alignItems: "center", gap: 4, width: 110 },
  count: { fontSize: 44, fontWeight: "800", color: colors.brand },
  away: { backgroundColor: colors.fireSoft, borderRadius: radius.md, padding: space.sm },
  timerTrack: { height: 8, borderRadius: 4, backgroundColor: "#e2e8f0", overflow: "hidden" },
  timerFill: { height: "100%", borderRadius: 4 },
  prompt: { fontSize: 18, lineHeight: 26, fontWeight: "700", color: colors.text, marginVertical: space.xs },
  option: { minHeight: 50, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" },
  optionText: { fontSize: 16, fontWeight: "600", color: colors.text },
  optionChosen: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  optionRight: { borderColor: colors.success, backgroundColor: colors.successSoft },
  optionWrong: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  tally: { flex: 1, alignItems: "center", gap: 2, padding: space.sm, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border },
});
