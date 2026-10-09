import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getPronunciation, playbackUri, type Pronunciation } from "../lib/speaking";
import { colors, radius, space, type } from "../lib/theme";

const POLL_MS = 3000;
const MAX_POLLS = 40;

type Word = Pronunciation["words"][number];

/**
 * MOB-07 — pronunciation feedback for one saved answer (Azure, made after the
 * upload): the four scores, the transcript with each word marked, and — for
 * a word to work on — what to fix, with that word's own moment of the
 * recording to listen to again.
 */
export function PronunciationFeedback({ recordingId, playbackUrl }: { recordingId: string; playbackUrl: string }) {
  const [result, setResult] = useState<Pronunciation | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const response = await getPronunciation(recordingId);
      if (cancelled) return;
      if (response.ok) setResult(response.data);
      const pending = !response.ok || response.data.status === "pending" || response.data.status === "processing";
      polls += 1;
      if (pending && polls < MAX_POLLS) timer = setTimeout(() => void read(), POLL_MS);
    };
    void read();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [recordingId]);

  if (!result || result.status === "pending" || result.status === "processing") {
    return <Text style={type.small}>Đang chép lời và chấm phát âm…</Text>;
  }
  if (result.status === "not_available") return null;
  if (result.status === "failed") return <Text style={type.small}>Chưa chấm được phát âm cho câu này.</Text>;

  const toWork = result.words.filter((word) => word.status !== "correct");
  const active = selected !== null ? result.words[selected] : null;

  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.scores}>
        <Score label="Tổng" value={result.overallScore} />
        <Score label="Chính xác" value={result.accuracyScore} />
        <Score label="Trôi chảy" value={result.fluencyScore} />
        <Score label="Ngữ điệu" value={result.prosodyScore} />
      </View>

      {result.words.length ? (
        <>
          <Text style={type.small}>
            {toWork.length ? `Bấm vào từ được tô màu để xem cách sửa và nghe lại đoạn đó (${toWork.length} từ cần luyện).` : "Tất cả các từ đều được phát âm rõ ràng."}
          </Text>
          <View style={styles.words}>
            {result.words.map((word, index) => (
              <Pressable
                key={`${index}-${word.word}`}
                accessibilityRole="button"
                accessibilityLabel={`${word.display}: ${word.status === "correct" ? "đúng" : word.status === "needs_improvement" ? "gần đúng" : "chưa đúng"}`}
                onPress={() => setSelected(selected === index ? null : index)}
                style={[styles.word, word.status === "needs_improvement" && styles.wordNear, word.status === "incorrect" && styles.wordWrong, selected === index && styles.wordSelected]}
              >
                <Text style={[styles.wordText, word.status === "incorrect" && { color: colors.danger }, word.status === "needs_improvement" && { color: "#b45309" }]}>{word.display}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : result.transcript ? (
        <Text style={styles.transcript}>“{result.transcript}”</Text>
      ) : null}

      {active ? <WordDetail key={selected} word={active} playbackUrl={playbackUrl} /> : null}
    </View>
  );
}

/** One word: its feedback, and its moment of the recording to hear again. */
function WordDetail({ word, playbackUrl }: { word: Word; playbackUrl: string }) {
  const player = useAudioPlayer(playbackUri(playbackUrl));
  const status = useAudioPlayerStatus(player);
  const end = useRef<number | null>(null);

  // Stop at the end of the word.
  useEffect(() => {
    if (end.current !== null && status.playing && status.currentTime >= end.current) {
      player.pause();
      end.current = null;
    }
  }, [status.currentTime, status.playing, player]);

  function listen() {
    end.current = word.endTime + 0.15;
    void player.seekTo(Math.max(0, word.startTime - 0.12)).then(() => player.play());
  }

  return (
    <View style={styles.detail}>
      <View style={styles.detailHead}>
        <Text style={styles.detailWord}>{word.display}</Text>
        {word.pronunciationScore !== null ? <Text style={type.small}>{Math.round(word.pronunciationScore)}/100</Text> : null}
      </View>
      <Text style={type.body}>{word.feedback}</Text>
      <Pressable accessibilityRole="button" onPress={listen} style={styles.listen}>
        <Text style={styles.listenText}>▶ Nghe lại đoạn bạn nói từ này</Text>
      </Pressable>
    </View>
  );
}

function Score({ label, value }: { label: string; value: number | null }) {
  return (
    <View style={styles.score}>
      <Text style={styles.scoreValue}>{value === null ? "–" : Math.round(value)}</Text>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scores: { flexDirection: "row", gap: 8 },
  score: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  scoreValue: { fontSize: 20, fontWeight: "900", color: colors.text },
  scoreLabel: { fontSize: 11, fontWeight: "700", color: colors.textFaint },
  words: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  word: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: "transparent" },
  wordNear: { backgroundColor: "#fffbeb", borderColor: "#fcd34d" },
  wordWrong: { backgroundColor: colors.dangerSoft, borderColor: "#fda4af" },
  wordSelected: { borderColor: colors.navy, borderWidth: 2 },
  wordText: { fontSize: 16, color: colors.text },
  transcript: { fontSize: 15, lineHeight: 22, fontStyle: "italic", color: colors.text },
  detail: { gap: 6, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, padding: space.sm },
  detailHead: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  detailWord: { fontSize: 18, fontWeight: "900", color: colors.text },
  listen: { alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.brandSoft },
  listenText: { fontSize: 13, fontWeight: "800", color: colors.brandInk },
});
