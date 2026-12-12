import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Playback } from "../../../components/AnswerRecorder";
import { PronunciationFeedback } from "../../../components/PronunciationFeedback";
import { AiLimitNotice } from "../../../components/premium";
import { Button, Card, Loading, Notice } from "../../../components/ui";
import { FOLLOW_UP_SUFFIX, getMockTest, type MockTest, isMockLesson, lessonKindLabel, mockSlugForLesson } from "../../../lib/examiner";
import {
  getAiAssessment,
  getPronunciation,
  getSession,
  getTopic,
  playbackUri,
  requestAiAssessment,
  type Pronunciation,
  type SpeakingAiAssessment,
  type SpeakingCriterion,
  type SpeakingSession,
} from "../../../lib/speaking";
import { aiLimitOf, otherLimitText, type AiLimit } from "../../../lib/premiumRules";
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
  // What was asked: a topic's questions, or — for a mock test / AI examiner session — the test's
  // questions in order with the examiner's follow-ups (MOB-14).
  const [review, setReview] = useState<{ title: string; eyebrow: string; items: ReviewItem[] } | null>(null);
  const [pronunciation, setPronunciation] = useState<Record<string, Pronunciation>>({});
  const [assessment, setAssessment] = useState<SpeakingAiAssessment | null>(null);
  const [failed, setFailed] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  // MOB-19: the daily cap (HTTP 429 AI_DAILY_LIMIT) is its own notice, with the upgrade offer for a Free learner.
  const [aiLimit, setAiLimit] = useState<AiLimit | null>(null);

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
      const lessonId = loaded.data.attempt.lessonId;
      if (isMockLesson(lessonId)) {
        const test = await getMockTest(mockSlugForLesson(lessonId));
        if (cancelled) return;
        setReview(test.ok ? { title: test.data.title, eyebrow: lessonKindLabel(lessonId), items: withUnmatched(mockItems(test.data, loaded.data.examinerTurns ?? []), loaded.data) } : fallbackReview(loaded.data, lessonId));
      } else {
        const topicResult = await getTopic(lessonId);
        if (cancelled) return;
        if (topicResult.ok) {
          const topic = topicResult.data;
          setReview({ title: topic.title, eyebrow: `Part ${topic.part}`, items: withUnmatched(topic.questions.map((question) => ({ key: question.key, text: question.questionText, label: "", part: topic.part, followUp: false })), loaded.data) });
        } else setReview(fallbackReview(loaded.data, lessonId));
      }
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
    setAiLimit(null);
    const result = await requestAiAssessment(attemptId);
    setRequesting(false);
    if (result.ok) {
      setAssessment(result.data);
      return;
    }
    const cap = aiLimitOf(result.failure);
    if (cap) setAiLimit(cap);
    else setRequestError(otherLimitText(result.failure) ?? "AI tạm thời chưa chấm được. Hãy thử lại sau.");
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
  const questions = review ? review.items.filter((item) => byKey.has(item.key)) : [];
  const result = assessment?.status === "completed" ? assessment.result : null;
  const working = assessment?.status === "pending" || assessment?.status === "processing";

  return (
    <Shell>
      <ScrollView contentContainerStyle={styles.content}>
        {review ? (
          <View style={{ gap: 2 }}>
            <Text style={type.eyebrow}>{review.eyebrow}</Text>
            <Text style={type.heading}>{review.title}</Text>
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
            {aiLimit ? <AiLimitNotice limit={aiLimit} /> : null}
            {requestError ? <Text style={styles.warn}>{requestError}</Text> : null}
          </Card>
        ) : null}

        {questions.map((question, index) => {
          const recording = byKey.get(question.key);
          const feedback = result?.answers.find((answer) => answer.questionKey === question.key);
          return (
            <Card key={question.key}>
              <Text style={type.eyebrow}>
                {question.followUp ? "Câu hỏi thêm của giám khảo" : `Câu ${questions.slice(0, index + 1).filter((entry) => !entry.followUp).length}`}
                {question.label ? ` · ${question.label}` : ""}
              </Text>
              <Text style={styles.question}>{question.text}</Text>
              {recording ? <Playback uri={playbackUri(recording.playbackUrl)} label="Nghe câu trả lời" /> : null}
              {recording ? <PronunciationFeedback recordingId={recording.id} playbackUrl={recording.playbackUrl} /> : null}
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


type ReviewItem = { key: string; text: string; label: string; part: number; followUp: boolean };

/**
 * When the questions cannot be loaded, the session still lists its recordings (with the examiner's
 * follow-up questions, which the session itself carries), so a submitted session never shows empty.
 */
function fallbackReview(session: SpeakingSession, lessonId: string): { title: string; eyebrow: string; items: ReviewItem[] } {
  return { title: "Phiên Speaking", eyebrow: lessonKindLabel(lessonId), items: withUnmatched([], session) };
}

/** Appends every recording that matches no listed question, so nothing recorded is hidden. */
function withUnmatched(items: ReviewItem[], session: SpeakingSession): ReviewItem[] {
  const known = new Set(items.map((item) => item.key));
  const extra = session.recordings
    .filter((recording) => !known.has(recording.questionKey))
    .map((recording, index): ReviewItem => {
      const turn = session.examinerTurns?.find((candidate) => candidate.key === recording.questionKey);
      const followUp = Boolean(turn) || recording.questionKey.endsWith(FOLLOW_UP_SUFFIX);
      return { key: recording.questionKey, text: turn?.questionText ?? (followUp ? "Câu hỏi thêm của giám khảo" : `Câu trả lời ${items.length + index + 1}`), label: "", part: turn?.part ?? 0, followUp };
    });
  return [...items, ...extra];
}

/** A mock test's questions in order, each followed by the examiner's follow-up when it asked one. */
function mockItems(test: MockTest, turns: { key: string; parentKey: string; questionText: string }[]): ReviewItem[] {
  const scripted = [
    ...test.part1Topics.flatMap((topic) => topic.questions.map((question) => ({ part: 1, question }))),
    ...test.part2Topic.questions.map((question) => ({ part: 2, question })),
    ...test.part3Topic.questions.map((question) => ({ part: 3, question })),
  ];
  return scripted.flatMap(({ part, question }): ReviewItem[] => {
    const item = { key: question.key, text: question.questionText, label: `Part ${part}`, part, followUp: false };
    const turn = turns.find((candidate) => candidate.parentKey === question.key);
    return turn ? [item, { key: turn.key, text: turn.questionText, label: `Part ${part}`, part, followUp: true }] : [item];
  });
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
