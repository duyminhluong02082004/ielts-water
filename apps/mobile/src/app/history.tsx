import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "../components/Icon";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../components/ui";
import { attemptHref, describeActivity, describeResult, formatRelativeTime, getHistoryPage, type HistoryItem } from "../lib/insights";
import { SKILLS, formatStudyTime, type SkillId } from "../lib/skills";
import { colors, radius, space, type } from "../lib/theme";

/**
 * MOB-16 — every submitted attempt across the four skills, newest first, with a
 * skill filter and "Xem thêm" paging (the website's History on /progress).
 * Writing and Speaking open their review; Reading and Listening reopen the lesson.
 */
export default function HistoryScreen() {
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  // A response for a filter the learner has already left must not land on the new one.
  const requestRef = useRef(0);
  // Whether "Xem thêm" has loaded further pages: a reload on focus then keeps them (as speaking/history.tsx does).
  const pagedRef = useRef(false);
  const loadedRef = useRef(false);

  const load = useCallback(
    async (filter: SkillId | null) => {
      const request = ++requestRef.current;
      const page = await getHistoryPage(filter, null);
      if (request !== requestRef.current) return;
      if (!page.ok) {
        // A refresh that fails leaves what is already on screen.
        if (!loadedRef.current) setFailed(true);
        return;
      }
      loadedRef.current = true;
      setFailed(false);
      const fresh = page.data.items;
      const freshIds = new Set(fresh.map((entry) => entry.attemptId));
      // Page 1 is refreshed; pages loaded with "Xem thêm" stay (new items first, changed ones updated).
      setItems((current) => (current && pagedRef.current ? [...fresh, ...current.filter((entry) => !freshIds.has(entry.attemptId))] : fresh));
      if (!pagedRef.current) setCursor(page.data.nextCursor);
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void retry; // "Thử lại" bumps it
      void load(skill);
    }, [load, skill, retry]),
  );

  const choose = (value: SkillId | null) => {
    if (value === skill) return;
    pagedRef.current = false;
    loadedRef.current = false;
    setItems(null);
    setCursor(null);
    setFailed(false);
    setMoreFailed(false);
    setLoadingMore(false);
    setSkill(value);
  };

  const more = async () => {
    if (!cursor) return;
    const request = requestRef.current;
    setLoadingMore(true);
    setMoreFailed(false);
    const page = await getHistoryPage(skill, cursor);
    setLoadingMore(false);
    if (request !== requestRef.current) return;
    if (!page.ok) {
      setMoreFailed(true);
      return;
    }
    pagedRef.current = true;
    setItems((current) => [...(current ?? []), ...page.data.items]);
    setCursor(page.data.nextCursor);
  };

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Lịch sử</Eyebrow>
        <Text style={type.title}>Các bài đã làm</Text>
        <Text style={type.body}>Mọi bài bạn đã nộp ở cả bốn kỹ năng, mới nhất trước.</Text>
      </View>

      <View style={styles.filters}>
        <Chip label="Tất cả" active={skill === null} onPress={() => choose(null)} />
        {SKILLS.map((entry) => (
          <Chip key={entry.id} label={entry.label} active={skill === entry.id} onPress={() => choose(entry.id)} />
        ))}
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Không tải được lịch sử. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => { setFailed(false); setRetry((value) => value + 1); }} />
        </>
      ) : !items ? (
        <Loading label="Đang tải lịch sử…" />
      ) : items.length === 0 ? (
        <Card>
          <Text style={type.body}>
            {skill ? `Bạn chưa nộp bài ${SKILLS.find((entry) => entry.id === skill)?.label ?? ""} nào.` : "Bạn chưa nộp bài nào. Làm một bài để bắt đầu nhé!"}
          </Text>
          <Button label="Bắt đầu luyện tập" onPress={() => router.push("/practice")} />
        </Card>
      ) : (
        <>
          {items.map((item) => {
            const meta = SKILLS.find((entry) => entry.id === item.skill);
            const target = attemptHref(item);
            const details = [
              item.accuracy !== null ? `Chính xác ${Math.round(item.accuracy)}%` : null,
              item.bandEstimate !== null ? `Band ${item.bandEstimate}` : null,
              item.speakingSeconds ? `Nói ${formatStudyTime(item.speakingSeconds)}` : null,
              item.timeSpentSeconds ? `Thời gian ${formatStudyTime(item.timeSpentSeconds)}` : null,
            ].filter(Boolean);
            const body = (
              <Card>
                <View style={styles.head}>
                  {meta ? <Icon name={meta.icon} size={16} color={colors.brandStrong} /> : null}
                  <Text style={styles.meta}>
                    {item.kind ? `${meta?.label ?? "Bài tập"} · ${describeActivity(item)}` : (meta?.label ?? "Bài tập")}
                  </Text>
                  <Text style={styles.date}>{formatRelativeTime(item.submittedAt)}</Text>
                </View>
                <Text style={type.heading} numberOfLines={2}>
                  {item.title ?? "Nội dung không còn trên hệ thống"}
                </Text>
                <Text style={type.body}>{describeResult(item)}</Text>
                {details.length > 0 ? <Text style={type.small}>{details.join(" · ")}</Text> : null}
                {target ? <Text style={styles.cta}>{target.label}</Text> : null}
              </Card>
            );
            return target ? (
              <Pressable
                key={item.attemptId}
                accessibilityRole="button"
                accessibilityLabel={`${target.label.replace(" →", "")} ${item.title ?? "bài đã làm"}`}
                onPress={() => router.push(target.href)}
                style={({ pressed }) => [pressed && { opacity: 0.85 }]}
              >
                {body}
              </Pressable>
            ) : (
              <View key={item.attemptId}>{body}</View>
            );
          })}
          {moreFailed ? <Notice tone="danger">Chưa tải thêm được. Kiểm tra mạng rồi thử lại.</Notice> : null}
          {cursor ? <Button label="Xem thêm" variant="secondary" loading={loadingMore} onPress={() => void more()} /> : null}
        </>
      )}
    </Screen>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderCyan, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 14, fontWeight: "700", color: colors.brandInk },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  meta: { flex: 1, fontSize: 12, fontWeight: "700", color: colors.textFaint },
  date: { fontSize: 12, color: colors.textFaint },
  cta: { fontSize: 14, fontWeight: "800", color: colors.brandStrong, marginTop: space.xs },
});
