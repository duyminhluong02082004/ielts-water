import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Playback } from "../../../components/AnswerRecorder";
import { Button, Card, Loading, Notice } from "../../../components/ui";
import {
  getAiAssessment,
  getPronunciation,
  getSession,
  getTopic,
  requestAiAssessment,
  type Pronunciation,
  type SpeakingAiAssessment,
  type SpeakingCriterion,
  type SpeakingSession,
  type SpeakingTopic,
} from "../../../lib/speaking";
import { colors, radius, space, type } from "../../../lib/theme";

const POLL_MS = 4000;

/**
 * MOB-07 — a submitted Speaking session: each answer to listen to, with the
 * transcript and pronunciation scores (Azure, made after upload), and the
 * AI assessment of the whole session on request — the website's review.
 */
export default function SpeakingSessionScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const [session, setSession] = useState<SpeakingSession | null>(null);
  const [topic, setTopic] = useState<SpeakingTopic | null>(null);
  const [pronunciation, setPronunciation] = useState<Record<string, Pronunciation>>({});
  const [assessment, setAssessment] = useState<SpeakingAiAssessment | null>(null);
  const [failed, setFailed] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const refresh = useCallback(async (current: SpeakingSession) => {
    const [scores, ai] = await Promise.all([
      Promise.all(current.recordings.map((recording) => getPronunciation(recording.id))),
      getAiAssessment(current.attempt.id),
    ]);
    setPronunciation(Object.fromEntries(scores.filter((result) => result.ok).map((result) => [(result as { data: Pronunciation }).data.recordingId, (result as { data: Pronunciation }).data])));
    if (ai.ok) setAssessment(ai.data);
  }, []);

  useEffect(() => {
    if (!attemptId) return;
    let cancelled = false;
    void (async () => {
      const loaded = await getSession(attemptId);
      if (cancelled) return;
      if (!loaded.ok) {
        setFailed(true);
        return;
      }
      setSession(loaded.data);
      const topicResult = await getTopic(loaded.data.attempt.lessonId);
      if (!cancelled && topicResult.ok) setTopic(topicResult.data);
      if (!cancelled) await refresh(loaded.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId, refresh]);

  // Transcripts and the AI assessment are made in the background: keep reading while either is running.
  const waiting =
    Object.values(pronunciation).some((entry) => entry.status === "pending" || entry.status === "processing") ||
    assessment?.status === "pending" ||
    assessment?.status === "processing";

  useEffect(() => {
    if (!waiting || !session) return;
    const timer = setInterval(() => void refresh(session), POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, session, refresh]);

  async function ask() {
    if (!attemptId) return;
    setRequesting(true);
    setRequestError(null);
    const result = await requestAiAssessment(attemptId);
    setRequesting(false);
    if (result.ok) setAssessment(result.data);
    else
      setRequestError(
        result.failure.kind === "http" && (result.failure.status === 429 || result.failure.code === "AI_DAILY_LIMIT")
          ? "Hôm nay bạn đã dùng hết lượt chấm AI. Hãy quay lại vào ngày mai."
          : "AI tạm thời chưa chấm được. Hãy thử lại sau.",
      );
  }

  if (failed) {
    return (
      <Shell>
        <View style={{ padding: space.md }}>
          <Notice tone="danger">Không mở được phiên luyện này.</Notice>
        </View>
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <Loading label="Đang mở phiên luyện…" />
      </Shell>
    );
  }

  const byKey = new Map(session.recordings.map((recording) => [recording.questionKey, recording]));
  const questions = topic ? topic.questions.filter((question) => byKey.has(question.key)) : [];
  const result = assessment?.status === "completed" ? assessment.result : null;
  const working = assessment?.status === "pending" || assessment?.status === "processing";

  return (
    <Shell>
      <ScrollView contentContainerStyle={styles.content}>
        {topic ? (
          <View style={{ gap: 2 }}>
            <Text style={type.eyebrow}>Part {topic.part}</Text>
            <Text style={type.heading}>{topic.title}</Text>
          </View>
        ) : null}

        {assessment && !assessment.aiAvailable ? null : result ? (
          <Card tone="brand">
            <Text style={styles.label}>Nhận xét của AI</Text>
            <Text style={[type.body, { color: colors.text }]}>{result.summary}</Text>
            <Criterion name="Fluency & Coherence" criterion={result.criteria.fluencyCoherence} />
            <Criterion name="Lexical Resource" criterion={result.criteria.lexicalResource} />
            <Criterion name="Grammatical Range & Accuracy" criterion={result.criteria.grammaticalRange} />
            <Text style={type.small}>Band ước tính từ lời nói đã chép lại — phát âm được nhận xét riêng, không chấm band.</Text>
            {result.priorityImprovements.map((item, index) => (
              <Text key={index} style={type.body}>
                {index + 1}. {item}
              </Text>
            ))}
          </Card>
        ) : assessment ? (
          <Card>
            <Text style={type.heading}>Chấm bằng AI</Text>
            <Text style={type.body}>
              {working
                ? "AI đang chấm phiên luyện của bạn…"
                : assessment.readiness === "waiting"
                  ? "Đang chép lại lời nói của bạn — khi xong là chấm được."
                  : assessment.readiness === "no_speech"
                    ? "Chưa đủ lời nói để chấm."
                    : assessment.status === "failed"
                      ? "Lần chấm trước chưa thành công."
                      : "Nhận band ước tính theo 3 tiêu chí, nhận xét từng câu trả lời và bản nói hay hơn."}
            </Text>
            {assessment.readiness === "ready" && !working ? (
              <Button label={assessment.status === "failed" ? "Thử chấm lại" : "Chấm bằng AI"} loading={requesting} onPress={() => void ask()} />
            ) : null}
            {working || assessment.readiness === "waiting" ? <Loading label="Đang xử lý…" /> : null}
            {requestError ? <Text style={styles.warn}>{requestError}</Text> : null}
          </Card>
        ) : null}

        {questions.map((question, index) => {
          const recording = byKey.get(question.key);
          const scores = recording ? pronunciation[recording.id] : undefined;
          const feedback = result?.answers.find((answer) => answer.questionKey === question.key);
          return (
            <Card key={question.key}>
              <Text style={type.eyebrow}>Câu {index + 1}</Text>
              <Text style={styles.question}>{question.questionText}</Text>
              {recording ? <Playback uri={recording.playbackUrl} label="Nghe câu trả lời" /> : null}
              {scores?.status === "completed" ? (
                <View style={{ gap: 6 }}>
                  <View style={styles.scores}>
                    <Score label="Tổng" value={scores.overallScore} />
                    <Score label="Chính xác" value={scores.accuracyScore} />
                    <Score label="Trôi chảy" value={scores.fluencyScore} />
                    <Score label="Ngữ điệu" value={scores.prosodyScore} />
                  </View>
                  {scores.transcript ? <Text style={styles.transcript}>“{scores.transcript}”</Text> : null}
                  {scores.words.filter((word) => word.status !== "correct").length ? (
                    <Text style={type.small}>
                      Từ cần luyện:{" "}
                      {scores.words
                        .filter((word) => word.status !== "correct")
                        .slice(0, 8)
                        .map((word) => word.display)
                        .join(", ")}
                    </Text>
                  ) : null}
                </View>
              ) : scores && (scores.status === "pending" || scores.status === "processing") ? (
                <Text style={type.small}>Đang chép lời và chấm phát âm…</Text>
              ) : null}
              {feedback ? (
                <View style={styles.feedback}>
                  <Text style={type.body}>{feedback.comment}</Text>
                  {feedback.betterVersion ? <Text style={styles.better}>Nói hay hơn: {feedback.betterVersion}</Text> : null}
                </View>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
    </Shell>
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

function Criterion({ name, criterion }: { name: string; criterion: SpeakingCriterion }) {
  return (
    <View style={styles.criterion}>
      <Text style={[type.body, { flex: 1, color: colors.text, fontWeight: "700" }]}>{name}</Text>
      <Text style={styles.band}>{criterion.band.toFixed(1)}</Text>
    </View>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title: "Xem lại phần nói" }} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  label: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: colors.brandStrong, textTransform: "uppercase" },
  question: { fontSize: 17, lineHeight: 24, fontWeight: "800", color: colors.text },
  scores: { flexDirection: "row", gap: 8 },
  score: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  scoreValue: { fontSize: 20, fontWeight: "900", color: colors.text },
  scoreLabel: { fontSize: 11, fontWeight: "700", color: colors.textFaint },
  transcript: { fontSize: 15, lineHeight: 22, fontStyle: "italic", color: colors.text },
  feedback: { gap: 4, borderLeftWidth: 3, borderLeftColor: colors.brandSoftBorder, paddingLeft: space.sm },
  better: { fontSize: 14, lineHeight: 20, color: colors.success },
  criterion: { flexDirection: "row", alignItems: "center", gap: space.sm },
  band: {
    fontSize: 17,
    fontWeight: "900",
    color: colors.brandInk,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 3,
    overflow: "hidden",
  },
  warn: { fontSize: 13, color: colors.danger },
});
