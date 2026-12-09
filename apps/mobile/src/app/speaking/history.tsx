import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../../components/ui";
import { getSpeakingProgress, lessonKindLabel, listMockTests, listSpeakingHistory, type SpeakingAttempt, type SpeakingProgress } from "../../lib/examiner";
import { listTopics } from "../../lib/speaking";
import { colors, space, type } from "../../lib/theme";

const minutes = (seconds: number | null) => (seconds === null ? "—" : seconds < 90 ? `${seconds} giây` : `${Math.round(seconds / 60)} phút`);

/** MOB-14 — the learner's finished Speaking sessions (practice, mock tests, AI examiner), newest first. */
export default function SpeakingHistoryScreen() {
  const [items, setItems] = useState<SpeakingAttempt[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<SpeakingProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  // Whether "Xem thêm" has loaded further pages: a reload on focus then keeps them (and their cursor).
  const pagedRef = useRef(false);
  const loadedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
    void retry; // "Thử lại" bumps it, so the screen loads again
    let cancelled = false;
    void (async () => {
      const [page, stats, mocks, p1, p2, p3] = await Promise.all([listSpeakingHistory(null), getSpeakingProgress(), listMockTests(), listTopics(1), listTopics(2), listTopics(3)]);
      if (cancelled) return;
      if (!page.ok) {
        // A refresh that fails leaves what is already on screen.
        if (!loadedRef.current) setFailed(true);
        return;
      }
      loadedRef.current = true;
      setFailed(false);
      const names: Record<string, string> = {};
      for (const result of [p1, p2, p3]) if (result.ok) for (const topic of result.data.items) names[topic.slug] = topic.title;
      if (mocks.ok)
        for (const test of mocks.data.items) {
          names[test.slug] = test.title;
          names[`spk-live-${test.slug.replace(/^spk-mock-/, "")}`] = test.title;
        }
      setTitles(names);
      if (stats.ok) setProgress(stats.data);
      const fresh = page.data.items;
      const freshIds = new Set(fresh.map((attempt) => attempt.id));
      setItems((current) => (current && pagedRef.current ? [...fresh, ...current.filter((attempt) => !freshIds.has(attempt.id))] : fresh));
      if (!pagedRef.current) setCursor(page.data.nextCursor);
    })();
    return () => {
      cancelled = true;
    };
    }, [retry]),
  );

  const more = useCallback(async () => {
    if (!cursor) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const page = await listSpeakingHistory(cursor);
    setLoadingMore(false);
    if (!page.ok) {
      setMoreFailed(true);
      return;
    }
    pagedRef.current = true;
    setItems((current) => [...(current ?? []), ...page.data.items]);
    setCursor(page.data.nextCursor);
  }, [cursor]);

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Speaking</Eyebrow>
        <Text style={type.title}>Lịch sử Speaking</Text>
        <Text style={type.body}>Mọi phiên luyện tập và bài thi thử bạn đã nộp, mới nhất trước. Chạm vào một phiên để nghe lại và xem nhận xét.</Text>
      </View>

      {progress ? (
        <Card tone="brand">
          <View style={styles.stats}>
            <Stat value={progress.totalSessions} label="Phiên đã làm" />
            <Stat value={progress.mockTestsCompleted} label="Bài thi thử" />
            <Stat value={progress.totalRecordings} label="Bản ghi" />
          </View>
        </Card>
      ) : null}

      {failed ? (
        <>
          <Notice tone="danger">Không tải được lịch sử. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => {
              setFailed(false);
              setRetry((value) => value + 1);
            }} />
        </>
      ) : !items ? (
        <Loading label="Đang tải lịch sử…" />
      ) : items.length === 0 ? (
        <Card>
          <Text style={type.body}>Bạn chưa hoàn thành phiên Speaking nào.</Text>
          <Button label="Bắt đầu luyện nói" onPress={() => (router.canGoBack() ? router.back() : router.replace("/speaking"))} />
        </Card>
      ) : (
        <>
          {items.map((attempt) => (
            <Pressable
              key={attempt.id}
              accessibilityRole="button"
              accessibilityLabel={`Xem lại ${titles[attempt.contentRef.lessonId] ?? "phiên Speaking"}`}
              onPress={() => router.push({ pathname: "/speaking/session/[attemptId]", params: { attemptId: attempt.id } })}
              style={({ pressed }) => [pressed && { opacity: 0.85 }]}
            >
              <Card>
                <Text style={styles.meta}>
                  {lessonKindLabel(attempt.contentRef.lessonId)} · {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleDateString("vi-VN") : "—"}
                </Text>
                <Text style={type.heading}>{titles[attempt.contentRef.lessonId] ?? "Chủ đề Speaking"}</Text>
                <Text style={type.small}>
                  {attempt.responses.length} bản ghi · luyện {minutes(attempt.timeSpentSeconds)}
                </Text>
                <Text style={styles.cta}>Xem lại →</Text>
              </Card>
            </Pressable>
          ))}
          {moreFailed ? <Notice tone="danger">Chưa tải thêm được. Kiểm tra mạng rồi thử lại.</Notice> : null}
          {cursor ? <Button label="Xem thêm" variant="secondary" loading={loadingMore} onPress={() => void more()} /> : null}
        </>
      )}
    </Screen>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: space.sm },
  statValue: { fontSize: 24, fontWeight: "900", color: colors.brandInk },
  meta: { fontSize: 12, fontWeight: "700", color: colors.textFaint, marginBottom: space.xs / 2 },
  cta: { fontSize: 14, fontWeight: "800", color: colors.brandStrong, marginTop: space.xs },
});
