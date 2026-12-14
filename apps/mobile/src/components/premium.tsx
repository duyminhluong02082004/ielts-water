import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { getCoach, getMyPlan, getPlans, requestCoach } from "../lib/premium";
import {
  COACH_DISCLAIMER,
  COACH_FAILURE_TEXT,
  COACH_SAMPLE,
  aiLimitOf,
  aiLimitText,
  coachFailureOf,
  formatVnDate,
  otherLimitText,
  planStatusLine,
  type AiLimit,
  type Coach,
  type MyPlan,
} from "../lib/premiumRules";
import { colors, radius, space, type } from "../lib/theme";
import { Button, Card, Notice } from "./ui";

/** "Gói của bạn": the learner's plan and the way to change it. Nothing until the plan is known (no flash of the wrong plan). */
export function PlanBadge() {
  const [plan, setPlan] = useState<MyPlan | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getMyPlan().then((result) => {
        if (!cancelled && result.ok) setPlan(result.data);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (!plan) return null;
  return (
    <Card tone={plan.tier === "FREE" ? "plain" : "brand"}>
      <Text style={styles.eyebrow}>Gói của bạn</Text>
      <Text style={[styles.planLine, plan.tier !== "FREE" && { color: colors.brandInk }]}>{planStatusLine(plan)}</Text>
      {plan.tier === "STAFF" ? null : <Button label={plan.tier === "PREMIUM" ? "Gia hạn" : "Nâng cấp Premium"} variant={plan.tier === "PREMIUM" ? "secondary" : "primary"} onPress={() => router.push("/premium")} />}
    </Card>
  );
}

/**
 * Under an AI feature that has just said "daily limit" (HTTP 429, code AI_DAILY_LIMIT). The upgrade button exists for
 * a Free learner only (`limit.upgradable`): a Premium learner or a staff member gets the plain "come back tomorrow".
 */
export function AiLimitNotice({ limit }: { limit: AiLimit }) {
  const [premiumCap, setPremiumCap] = useState<number | null>(null);
  const feature = limit.feature;

  useEffect(() => {
    if (!limit.upgradable || !feature) return;
    let cancelled = false;
    void getPlans().then((result) => {
      if (!cancelled && result.ok) setPremiumCap(result.data.caps.premium[feature] ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [limit.upgradable, feature]);

  return (
    <View style={{ gap: space.xs }} accessibilityRole="alert">
      <Notice>{aiLimitText(limit, premiumCap)}</Notice>
      {limit.upgradable ? <Button label="Nâng cấp Premium" onPress={() => router.push("/premium")} /> : null}
    </View>
  );
}

/**
 * "AI Coach" — a short weekly note written from the learner's own goal, entry test and plan. Premium and staff can
 * ask for one; a Free learner sees an example and the way to upgrade. Nothing while loading or when the first read fails.
 */
export function AiCoachCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const [coach, setCoach] = useState<Coach | null>(null);
  const [busy, setBusy] = useState(false);
  const [failureText, setFailureText] = useState<string | null>(null);
  const [limit, setLimit] = useState<AiLimit | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getCoach().then((result) => {
        if (!cancelled && result.ok) setCoach(result.data);
      });
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]),
  );

  if (!coach) return null;

  async function ask() {
    if (busy) return;
    setBusy(true);
    setFailureText(null);
    setLimit(null);
    const result = await requestCoach();
    setBusy(false);
    if (result.ok) {
      setCoach(result.data);
      return;
    }
    const cap = aiLimitOf(result.failure);
    if (cap) setLimit(cap);
    else setFailureText(otherLimitText(result.failure) ?? COACH_FAILURE_TEXT[coachFailureOf(result.failure)]);
  }

  if (coach.status === "LOCKED") {
    return (
      <Card>
        <View style={styles.head}>
          <Text style={[type.heading, { flex: 1 }]}>AI Coach</Text>
          <Text style={styles.tag}>Premium · Ví dụ</Text>
        </View>
        <Text style={type.body}>Mỗi tuần, AI Coach đọc mục tiêu, bài đầu vào và kế hoạch của bạn rồi viết vài dòng nhận xét. Đây là một ví dụ:</Text>
        <View style={{ gap: 6, opacity: 0.7 }}>
          <Text style={styles.headline}>{COACH_SAMPLE.headline}</Text>
          {COACH_SAMPLE.points.map((point) => (
            <Bullet key={point}>{point}</Bullet>
          ))}
        </View>
        <Button label="Mở khoá AI Coach với Premium" onPress={() => router.push("/premium")} />
      </Card>
    );
  }

  return (
    <Card>
      <View style={styles.head}>
        <Text style={[type.heading, { flex: 1 }]}>AI Coach</Text>
        {coach.note ? <Text style={type.small}>Viết ngày {formatVnDate(coach.note.generatedAt)}</Text> : null}
      </View>

      {coach.status === "NO_GOAL" ? <Text style={type.body}>{COACH_FAILURE_TEXT.no_goal}</Text> : null}
      {!coach.aiAvailable ? <Text style={type.body}>{COACH_FAILURE_TEXT.ai_unavailable}</Text> : null}

      {coach.note ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.headline}>{coach.note.headline}</Text>
          {coach.note.points.map((point) => (
            <Bullet key={point}>{point}</Bullet>
          ))}
        </View>
      ) : coach.status === "NOT_GENERATED" ? (
        <Text style={type.body}>Bạn chưa có nhận xét cho tuần này. Bấm nút bên dưới để AI Coach viết một nhận xét ngắn từ kế hoạch của bạn.</Text>
      ) : null}

      {coach.status !== "NO_GOAL" && coach.aiAvailable ? (
        <>
          <Button label={busy ? "Đang viết nhận xét…" : coach.note ? "Nhận nhận xét mới" : "Nhận nhận xét tuần này"} onPress={() => void ask()} loading={busy} disabled={coach.remainingToday <= 0} />
          <Text style={type.small}>Còn {coach.remainingToday} lượt hôm nay</Text>
        </>
      ) : null}

      {limit ? <AiLimitNotice limit={limit} /> : null}
      {failureText ? <Notice tone="danger">{failureText}</Notice> : null}
      {coach.note ? <Text style={type.small}>{COACH_DISCLAIMER}</Text> : null}
    </Card>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[type.body, { color: colors.brandStrong }]}>•</Text>
      <Text style={[type.body, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1.6, color: colors.brandStrong, textTransform: "uppercase" },
  planLine: { fontSize: 17, fontWeight: "800", color: colors.text },
  tag: { fontSize: 12, fontWeight: "800", color: colors.brandInk, backgroundColor: colors.brandSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, overflow: "hidden" },
  headline: { fontSize: 16, fontWeight: "800", color: colors.text },
});
