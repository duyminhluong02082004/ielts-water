import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { DeltaText, ResultBadge } from "../../../components/arena";
import { Card, Loading, Notice } from "../../../components/ui";
import { getMatchReview, MODE_LABELS, type MatchReview } from "../../../lib/arena";
import { colors, radius, space, type } from "../../../lib/theme";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; review: MatchReview };

/** ARN-01 on the app — the learning half of a match: every question, its answer and why. */
export default function MatchReviewScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void getMatchReview(matchId).then((result) => {
      if (cancelled) return;
      if (result.ok) setState({ kind: "ready", review: result.data });
      else setState(result.failure.kind === "http" && result.failure.status === 404 ? { kind: "missing" } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const review = state.kind === "ready" ? state.review : null;
  const mine = review?.players.find((player) => player.isMe);
  const opponent = review?.players.find((player) => !player.isMe);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.tint }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Xem lại trận" }} />
      {state.kind === "loading" ? <Loading /> : null}
      {state.kind === "missing" ? <Notice>Không tìm thấy trận này, hoặc bạn không tham gia trận.</Notice> : null}
      {state.kind === "error" ? <Notice tone="danger">Không tải được trận đấu. Hãy thử lại.</Notice> : null}
      {review && mine ? (
        <>
          <Text style={type.title}>{MODE_LABELS[review.mode].title}</Text>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <ResultBadge result={mine.result} voided={review.endReason === "no_answers"} />
              <Text style={[type.body, { flex: 1 }]}>
                Bạn: <Text style={styles.strong}>{mine.score}</Text> điểm, {mine.correct}/{review.questions.length} câu đúng
              </Text>
              <DeltaText delta={mine.delta} />
            </View>
            {opponent ? (
              <Text style={type.body}>
                {opponent.displayName}: <Text style={styles.strong}>{opponent.score}</Text> điểm, {opponent.correct}/{review.questions.length} câu đúng
              </Text>
            ) : (
              <Text style={type.small}>Luyện tập một mình — không tính Elo.</Text>
            )}
          </Card>
          {review.endReason === "no_answers" ? <Notice>Không tính xếp hạng: không ai trả lời câu nào nên Elo không đổi.</Notice> : null}
          {review.questions.map((question) => (
            <Card key={question.index}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={type.eyebrow}>Câu {question.index + 1}</Text>
                <Text style={{ fontSize: 13, fontWeight: "800", color: question.correct ? colors.success : colors.danger }}>
                  {question.myChoice === null ? "Không trả lời" : question.correct ? `Đúng · +${question.points}` : "Sai"}
                </Text>
              </View>
              <Text style={styles.prompt}>{question.prompt}</Text>
              {question.options.map((option, index) => (
                <View key={index} style={[styles.option, index === question.answer && styles.right, index === question.myChoice && index !== question.answer && styles.wrong]}>
                  <Text style={styles.optionText}>
                    {option}
                    {index === question.myChoice ? " · bạn chọn" : ""}
                  </Text>
                </View>
              ))}
              <Text style={type.body}>{question.explanation}</Text>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 60, gap: space.md },
  strong: { fontWeight: "800", color: colors.text },
  prompt: { fontSize: 16, lineHeight: 24, fontWeight: "700", color: colors.text },
  option: { borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9 },
  optionText: { fontSize: 15, color: colors.text },
  right: { borderColor: colors.success, backgroundColor: colors.successSoft },
  wrong: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
});
