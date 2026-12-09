import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice, Screen } from "../components/ui";
import {
  CONFUSION_TIPS,
  CORRECTION_TYPES,
  SPEAKING_CRITERIA,
  WRITING_CRITERIA,
  describeRecommendation,
  getMistakeProfile,
  percent,
  questionTypeLabel,
  type MistakeProfile,
  type TypeAccuracy,
} from "../lib/insights";
import { colors, radius, space, type } from "../lib/theme";

/**
 * MOB-16 — "Phân tích lỗi sai", the website's /progress/insights on the phone:
 * recommendations, accuracy by question type, True/False/Not Given confusions,
 * recurring Writing errors and mispronounced words. Every number is a count of
 * something the learner did; the API judges nothing on too little evidence.
 */
export default function InsightsScreen() {
  const [profile, setProfile] = useState<MistakeProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const loadedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      void retry; // "Thử lại" bumps it, so the screen loads again
      let cancelled = false;
      void getMistakeProfile().then((result) => {
        if (cancelled) return;
        if (result.ok) {
          loadedRef.current = true;
          setFailed(false);
          setProfile(result.data);
        } else if (!loadedRef.current) setFailed(true);
      });
      return () => {
        cancelled = true;
      };
    }, [retry]),
  );

  const nothing = profile ? profile.reading.answered + profile.listening.answered === 0 && profile.writing.essays === 0 && profile.speaking.sessions === 0 : false;

  return (
    <Screen edges={[]}>
      <View style={{ gap: 4 }}>
        <Eyebrow>Phân tích lỗi sai</Eyebrow>
        <Text style={type.title}>Bạn hay sai ở đâu?</Text>
        <Text style={type.body}>Tổng hợp từ chính các bài bạn đã nộp: dạng câu nào hay sai, lỗi nào lặp lại, từ nào phát âm chưa chuẩn, và nên luyện gì tiếp.</Text>
      </View>

      {failed ? (
        <>
          <Notice tone="danger">Chưa tải được phân tích. Kiểm tra mạng rồi thử lại.</Notice>
          <Button label="Thử lại" onPress={() => { setFailed(false); setRetry((value) => value + 1); }} />
        </>
      ) : !profile ? (
        <Loading label="Đang phân tích bài làm của bạn…" />
      ) : nothing ? (
        <Card>
          <Text style={type.heading}>Làm 2–3 bài để xem phân tích</Text>
          <Text style={type.body}>Hãy làm vài bài Reading hoặc Listening, nộp một bài Writing có chấm AI, hoặc một phiên Speaking. Phân tích sẽ rõ dần sau 2–3 bài.</Text>
          <Button label="Bắt đầu luyện tập" onPress={() => router.push("/practice")} />
        </Card>
      ) : (
        <>
          <Text style={type.heading}>Nên luyện gì tiếp</Text>
          {profile.recommendations.length === 0 ? (
            <Card>
              <Text style={type.body}>Chưa thấy điểm yếu nào đủ rõ. Cứ tiếp tục luyện — khi một dạng câu hỏi hay một lỗi lặp lại đủ nhiều, gợi ý sẽ xuất hiện ở đây.</Text>
            </Card>
          ) : (
            profile.recommendations.map((item, index) => {
              const view = describeRecommendation(item);
              return (
                <Card key={index} tone="brand">
                  <Text style={type.eyebrow}>{view.eyebrow}</Text>
                  <Text style={type.heading}>{view.title}</Text>
                  <Text style={type.body}>{view.reason}</Text>
                  <Button label={view.action} onPress={() => router.push(view.href)} />
                </Card>
              );
            })
          )}

          <ObjectiveCard title="Reading" answered={profile.reading.answered} accuracy={profile.reading.accuracy} types={profile.reading.byType} onStart={() => router.push("/reading")} />
          {profile.reading.confusions.length > 0 ? (
            <Card>
              <Text style={type.heading}>Bạn hay nhầm ở True / False / Not Given</Text>
              {profile.reading.confusions.slice(0, 4).map((item) => (
                <View key={`${item.expected}|${item.chosen}`} style={styles.tip}>
                  <Text style={styles.tipHead}>
                    Đáp án <Text style={{ color: colors.success }}>{item.expected}</Text> nhưng bạn chọn <Text style={{ color: colors.danger }}>{item.chosen}</Text> — {item.count} lần
                  </Text>
                  {CONFUSION_TIPS[`${item.expected}|${item.chosen}`] ? <Text style={type.body}>{CONFUSION_TIPS[`${item.expected}|${item.chosen}`]}</Text> : null}
                </View>
              ))}
            </Card>
          ) : null}
          <ObjectiveCard title="Listening" answered={profile.listening.answered} accuracy={profile.listening.accuracy} types={profile.listening.byType} onStart={() => router.push("/listening")} />

          <Card>
            <View style={styles.titleRow}>
              <Text style={type.heading}>Writing</Text>
              <Text style={type.small}>{profile.writing.essays > 0 ? `${profile.writing.essays} bài có chấm AI` : "Chưa có bài chấm AI"}</Text>
            </View>
            {profile.writing.essays === 0 ? (
              <>
                <Text style={type.body}>Nộp một bài Writing và bấm chấm bằng AI để thấy tiêu chí và lỗi lặp lại của bạn.</Text>
                <Button label="Làm một bài Writing" variant="secondary" onPress={() => router.push("/writing")} />
              </>
            ) : (
              <>
                {(Object.keys(WRITING_CRITERIA) as (keyof typeof WRITING_CRITERIA)[]).map((key) => (
                  <BandBar key={key} label={WRITING_CRITERIA[key]} band={profile.writing.averages[key]} weakest={key === profile.writing.weakest} />
                ))}
                {profile.writing.recurringIssues.length > 0 ? <Text style={styles.sub}>Lỗi lặp lại</Text> : null}
                {profile.writing.recurringIssues.map((issue) => (
                  <View key={issue.issue} style={styles.tip}>
                    <Text style={styles.tipHead}>
                      {issue.issue} <Text style={{ fontWeight: "400", color: colors.textFaint }}>· {issue.count} lần, {issue.essays} bài</Text>
                    </Text>
                    <Text style={type.body}>
                      <Text style={{ color: colors.danger, textDecorationLine: "line-through" }}>{issue.example.original}</Text> →{" "}
                      <Text style={{ color: colors.success }}>{issue.example.correction}</Text>
                    </Text>
                  </View>
                ))}
                {profile.writing.correctionTypes.length > 0 ? (
                  <View style={styles.chips}>
                    {profile.writing.correctionTypes.map((entry) => (
                      <Text key={entry.type} style={styles.chip}>
                        {CORRECTION_TYPES[entry.type] ?? "Lỗi khác"}: {entry.count}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </Card>

          <Card>
            <View style={styles.titleRow}>
              <Text style={type.heading}>Speaking</Text>
              <Text style={type.small}>{profile.speaking.sessions > 0 ? `${profile.speaking.sessions} phiên` : "Chưa có phiên"}</Text>
            </View>
            {profile.speaking.sessions === 0 ? (
              <>
                <Text style={type.body}>Ghi âm một phiên Speaking để thấy những từ bạn hay phát âm chưa chuẩn.</Text>
                <Button label="Luyện Speaking" variant="secondary" onPress={() => router.push("/speaking")} />
              </>
            ) : (
              <>
                {Object.values(profile.speaking.averages).some((value) => value !== null) ? (
                  (Object.keys(SPEAKING_CRITERIA) as (keyof typeof SPEAKING_CRITERIA)[]).map((key) => (
                    <BandBar key={key} label={SPEAKING_CRITERIA[key]} band={profile.speaking.averages[key]} weakest={key === profile.speaking.weakest} />
                  ))
                ) : (
                  <Text style={type.body}>Chưa có phiên nào được AI nhận xét — mở một phiên đã nộp và bấm chấm bằng AI.</Text>
                )}
                <Text style={styles.sub}>Từ hay phát âm chưa chuẩn</Text>
                {profile.speaking.mispronounced.length > 0 ? (
                  <View style={styles.chips}>
                    {profile.speaking.mispronounced.map((entry) => (
                      <Text key={entry.word} style={[styles.chip, styles.chipDanger]}>
                        {entry.word} ×{entry.count}
                      </Text>
                    ))}
                  </View>
                ) : (
                  <Text style={type.body}>Chưa có từ nào sai lặp lại{profile.speaking.wordsScored > 0 ? ` trong ${profile.speaking.wordsScored} từ đã chấm` : ""}.</Text>
                )}
              </>
            )}
          </Card>

          <Text style={type.small}>Dựa trên tối đa 100 bài Reading/Listening, 50 bài Writing và 50 phiên Speaking gần nhất. Một dạng câu hỏi chỉ được đánh giá khi bạn đã làm ít nhất 5 câu dạng đó.</Text>
        </>
      )}
    </Screen>
  );
}

function ObjectiveCard({ title, answered, accuracy, types, onStart }: { title: string; answered: number; accuracy: number | null; types: TypeAccuracy[]; onStart: () => void }) {
  return (
    <Card>
      <View style={styles.titleRow}>
        <Text style={type.heading}>{title}</Text>
        <Text style={type.small}>{answered > 0 && accuracy !== null ? `Đúng ${percent(accuracy)} · ${answered} câu` : "Chưa có bài"}</Text>
      </View>
      {types.length === 0 ? (
        <>
          <Text style={type.body}>Làm một bài {title} để bắt đầu thấy dạng câu nào bạn hay sai.</Text>
          <Button label={`Làm bài ${title}`} variant="secondary" onPress={onStart} />
        </>
      ) : (
        types.map((entry) => {
          const tone = !entry.judged ? colors.border : entry.weak ? colors.danger : entry.accuracy >= 0.8 ? colors.success : colors.brand;
          return (
            <View key={entry.type} style={{ gap: 5 }}>
              <View style={styles.titleRow}>
                <Text style={[styles.rowLabel, entry.weak && { color: colors.danger }]}>{questionTypeLabel(entry.type)}</Text>
                <Text style={type.small}>
                  {entry.correct}/{entry.answered}
                  {!entry.judged ? " · chưa đủ dữ liệu" : ""}
                </Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.max(3, Math.min(100, entry.accuracy * 100))}%`, backgroundColor: tone }]} />
              </View>
            </View>
          );
        })
      )}
    </Card>
  );
}

function BandBar({ label, band, weakest }: { label: string; band: number | null; weakest: boolean }) {
  return (
    <View style={{ gap: 5 }}>
      <View style={styles.titleRow}>
        <Text style={[styles.rowLabel, weakest && { color: colors.danger }]}>
          {label}
          {weakest ? " · yếu nhất" : ""}
        </Text>
        <Text style={type.small}>{band === null ? "—" : band.toFixed(1)}</Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${band === null ? 0 : Math.min(100, (band / 9) * 100)}%`, backgroundColor: weakest ? colors.danger : colors.brand }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.sm },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.text },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.brandSoft, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  tip: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: space.sm + 2, gap: 4 },
  tipHead: { fontSize: 14, fontWeight: "700", color: colors.text, lineHeight: 20 },
  sub: { fontSize: 14, fontWeight: "800", color: colors.text, marginTop: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { fontSize: 13, fontWeight: "700", color: colors.textMuted, backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5, overflow: "hidden" },
  chipDanger: { color: colors.danger, backgroundColor: colors.dangerSoft },
});
