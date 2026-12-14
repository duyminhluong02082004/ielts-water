import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AiLimitNotice } from "../../../components/premium";
import { Button, Card, Loading, Notice } from "../../../components/ui";
import { getAssessment, getAttempt, getWritingTask, requestAssessment, type CriterionResult, type WritingAssessment, type WritingAttempt, type WritingTask } from "../../../lib/writing";
import { aiLimitOf, otherLimitText, type AiLimit } from "../../../lib/premiumRules";
import { colors, radius, space, type } from "../../../lib/theme";

const POLL_MS = 4000;

const CORRECTION_TYPE: Record<string, string> = {
  grammar: "Ngữ pháp",
  vocabulary: "Từ vựng",
  spelling: "Chính tả",
  punctuation: "Dấu câu",
  cohesion: "Liên kết",
  task: "Yêu cầu đề",
};

/**
 * MOB-06 — a submitted essay and its AI assessment: asked for on request
 * (it is a large AI call, limited per day), made in the background and
 * polled, then the estimated band, the four criteria, and corrections that
 * quote the essay.
 */
export default function WritingReviewScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const [attempt, setAttempt] = useState<WritingAttempt | null>(null);
  const [task, setTask] = useState<WritingTask | null>(null);
  const [assessment, setAssessment] = useState<WritingAssessment | null>(null);
  const [failed, setFailed] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  // MOB-19: the daily cap (HTTP 429 AI_DAILY_LIMIT) is its own notice, with the upgrade offer for a Free learner.
  const [aiLimit, setAiLimit] = useState<AiLimit | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    let cancelled = false;
    void (async () => {
      const loaded = await getAttempt(attemptId);
      if (cancelled) return;
      if (!loaded.ok) {
        setFailed(true);
        return;
      }
      setAttempt(loaded.data);
      const [taskResult, assessed] = await Promise.all([getWritingTask(loaded.data.contentRef.lessonId), getAssessment(attemptId)]);
      if (cancelled) return;
      if (taskResult.ok) setTask(taskResult.data);
      if (assessed.ok) setAssessment(assessed.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const working = assessment?.status === "pending" || assessment?.status === "processing";

  useEffect(() => {
    if (!working || !attemptId) return;
    const timer = setInterval(() => {
      void getAssessment(attemptId).then((result) => {
        if (result.ok) setAssessment(result.data);
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [working, attemptId]);

  const ask = useCallback(async () => {
    if (!attemptId) return;
    setRequesting(true);
    setRequestError(null);
    setAiLimit(null);
    const result = await requestAssessment(attemptId);
    setRequesting(false);
    if (result.ok) {
      setAssessment(result.data);
      return;
    }
    const failure = result.failure;
    const cap = aiLimitOf(failure);
    if (cap) {
      setAiLimit(cap);
      return;
    }
    if (failure.kind === "network") setRequestError("Không kết nối được máy chủ. Thử lại sau.");
    else setRequestError(otherLimitText(failure) ?? (failure.code === "ESSAY_TOO_SHORT" ? "Bài quá ngắn để chấm." : "AI tạm thời chưa chấm được. Hãy thử lại sau."));
  }, [attemptId]);

  if (failed) {
    return (
      <Shell>
        <View style={{ padding: space.md }}>
          <Notice tone="danger">Không mở được bài này.</Notice>
        </View>
      </Shell>
    );
  }
  if (!attempt) {
    return (
      <Shell>
        <Loading label="Đang mở bài viết…" />
      </Shell>
    );
  }

  const essay = attempt.responses.find((response) => response.responseType === "ESSAY")?.userAnswer ?? "";
  const result = assessment?.status === "completed" ? assessment.result : null;

  return (
    <Shell>
      <ScrollView contentContainerStyle={styles.content}>
        {task ? (
          <View style={{ gap: 2 }}>
            <Text style={type.eyebrow}>Task {task.task}</Text>
            <Text style={type.heading}>{task.title}</Text>
          </View>
        ) : null}

        {assessment && !assessment.aiAvailable ? (
          <Notice>Chấm bằng AI hiện chưa bật trên máy chủ.</Notice>
        ) : result ? (
          <>
            <Card tone="brand">
              <Text style={styles.label}>Band ước tính</Text>
              <Text style={styles.band}>{result.estimatedTaskBand.toFixed(1)}</Text>
              <Text style={type.small}>Ước tính từ 4 tiêu chí, làm tròn xuống — không phải điểm chính thức.</Text>
              <Text style={[type.body, { color: colors.text }]}>{result.summary}</Text>
            </Card>
            {result.priorityImprovements.length ? (
              <Card>
                <Text style={type.heading}>Ưu tiên sửa</Text>
                {result.priorityImprovements.map((item, index) => (
                  <Text key={index} style={type.body}>
                    {index + 1}. {item}
                  </Text>
                ))}
              </Card>
            ) : null}
            {criteriaOf(result).map(([name, criterion]) => (
              <Criterion key={name} name={name} criterion={criterion} />
            ))}
            {result.languageCorrections.length ? (
              <Card>
                <Text style={type.heading}>Sửa lỗi trong bài</Text>
                {result.languageCorrections.map((correction, index) => (
                  <View key={index} style={styles.correction}>
                    <Text style={styles.correctionType}>
                      {CORRECTION_TYPE[correction.type] ?? correction.type} · {correction.issue}
                    </Text>
                    <Text style={styles.original}>{correction.original}</Text>
                    <Text style={styles.fixed}>→ {correction.correction}</Text>
                    <Text style={type.small}>{correction.explanation}</Text>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        ) : assessment ? (
          <Card>
            <Text style={type.heading}>Chấm bằng AI</Text>
            <Text style={type.body}>
              {working
                ? "AI đang chấm bài của bạn theo 4 tiêu chí… thường mất 30–60 giây."
                : assessment.status === "failed"
                  ? "Lần chấm trước chưa thành công."
                  : !assessment.assessable
                    ? "Bài quá ngắn để chấm."
                    : "Nhận band ước tính, nhận xét theo 4 tiêu chí và các lỗi cần sửa, trích từ chính bài của bạn."}
            </Text>
            {assessment.assessable && !working ? (
              <Button label={assessment.status === "failed" ? "Thử chấm lại" : "Chấm bài bằng AI"} loading={requesting} onPress={() => void ask()} />
            ) : null}
            {working ? <Loading label="Đang chấm…" /> : null}
            {aiLimit ? <AiLimitNotice limit={aiLimit} /> : null}
            {requestError ? <Text style={styles.warn}>{requestError}</Text> : null}
          </Card>
        ) : null}

        <Card>
          <Text style={type.heading}>Bài viết của bạn</Text>
          <Text style={type.small}>{assessment ? `${assessment.wordCount} từ` : ""}</Text>
          {essay.split(/\n{2,}/).map((paragraph, index) => (
            <Text key={index} style={styles.essay}>
              {paragraph.trim()}
            </Text>
          ))}
        </Card>
      </ScrollView>
    </Shell>
  );
}

function criteriaOf(result: NonNullable<WritingAssessment["result"]>): [string, CriterionResult][] {
  const task: [string, CriterionResult][] = result.criteria.taskAchievement
    ? [["Task Achievement", result.criteria.taskAchievement]]
    : result.criteria.taskResponse
      ? [["Task Response", result.criteria.taskResponse]]
      : [];
  return [
    ...task,
    ["Coherence & Cohesion", result.criteria.coherenceCohesion],
    ["Lexical Resource", result.criteria.lexicalResource],
    ["Grammatical Range & Accuracy", result.criteria.grammaticalRangeAccuracy],
  ];
}

function Criterion({ name, criterion }: { name: string; criterion: CriterionResult }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={styles.criterionHead}>
        <Text style={[type.heading, { flex: 1, fontSize: 16 }]}>{name}</Text>
        <Text style={styles.criterionBand}>{criterion.band.toFixed(1)}</Text>
      </Pressable>
      {open ? (
        <View style={{ gap: space.sm }}>
          <List title="Điểm mạnh" items={criterion.strengths} />
          <List title="Điểm yếu" items={criterion.weaknesses} />
          <List title="Cách cải thiện" items={criterion.improvements} />
        </View>
      ) : (
        <Text style={styles.more}>Xem nhận xét</Text>
      )}
    </Card>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.listTitle}>{title}</Text>
      {items.map((item, index) => (
        <Text key={index} style={type.body}>
          • {item}
        </Text>
      ))}
    </View>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.tint }} edges={["bottom"]}>
      <Stack.Screen options={{ title: "Xem lại bài viết" }} />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl * 2 },
  label: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, color: colors.brandStrong, textTransform: "uppercase" },
  band: { fontSize: 44, fontWeight: "900", color: colors.text, letterSpacing: -1 },
  criterionHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  criterionBand: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.brandInk,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: "hidden",
  },
  more: { fontSize: 13, fontWeight: "700", color: colors.brandStrong },
  listTitle: { fontSize: 13, fontWeight: "800", color: colors.navy },
  correction: { gap: 3, paddingVertical: space.xs, borderTopWidth: 1, borderTopColor: colors.border },
  correctionType: { fontSize: 12, fontWeight: "800", color: colors.danger },
  original: { fontSize: 15, color: colors.textFaint, textDecorationLine: "line-through" },
  fixed: { fontSize: 15, fontWeight: "700", color: colors.success },
  essay: { fontSize: 16, lineHeight: 26, color: colors.text, fontFamily: "serif" },
  warn: { fontSize: 13, color: colors.danger },
});
