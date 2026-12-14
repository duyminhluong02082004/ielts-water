import * as Linking from "expo-linking";
import { Redirect, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Card, Eyebrow, Loading, Notice } from "../components/ui";
import { useAccount } from "../lib/account";
import { WEB_BASE_URL } from "../lib/api";
import {
  clearAwaitingPayment,
  dropAwaitingForOtherAccount,
  getAwaitingEntry,
  getAwaitingPayment,
  isAwaitingSettled,
  getMyPlan,
  getPlans,
  markAwaitingPayment,
  reopenAwaitingPayment,
  restoreAwaitingPayment,
  resumableAwaitingPayment,
  setAwaitingExpiry,
  settleAwaitingPayment,
  startCheckout,
} from "../lib/premium";
import {
  CHECKOUT_FAILURE_TEXT,
  activationAfterLoad,
  comparisonRows,
  formatPrice,
  formatVnDate,
  planStatusLine,
  premiumActivated,
  type CheckoutFailure,
  type MyPlan,
  type PremiumPlans,
} from "../lib/premiumRules";
import { colors, radius, space, type } from "../lib/theme";

const POLL_EVERY_MS = 3_000;
const POLL_FOR_MS = 60_000;

type Confirm = "idle" | "waiting" | "activated" | "late";

/**
 * "Premium" — what it costs, what each plan gets and the way to buy it (payOS, VietQR, in the phone's browser). The
 * app never decides the plan: coming back from payOS shows "waiting for confirmation" until the server's own plan
 * says Premium is on (its webhook switches it on).
 */
export default function PremiumScreen() {
  const { state } = useAccount();
  const [plans, setPlans] = useState<PremiumPlans | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);
  const [mine, setMine] = useState<MyPlan | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(() => (isAwaitingSettled() ? "late" : "idle"));
  // The poll reads this so a refresh in the middle of a wait never forgets what the plan was before paying.
  const confirmRef = useRef<Confirm>(confirm);
  useEffect(() => {
    confirmRef.current = confirm;
  });
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CheckoutFailure | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const signedIn = state.status === "signed-in";
  const accountId = state.status === "signed-in" ? state.account.id : null;

  const load = useCallback(async () => {
    const [p, m] = await Promise.all([getPlans(), getMyPlan()]);
    if (p.ok) {
      setPlans(p.data);
      setPlansFailed(false);
    } else setPlansFailed(true);
    dropAwaitingForOtherAccount(accountId);
    if (m.ok) {
      setMine(m.data);
      // The transfer may land after the minute the app waits: the server's plan decides, whatever the screen was showing.
      if (activationAfterLoad(getAwaitingEntry(), m.data, accountId)) {
        clearAwaitingPayment();
        setConfirm("activated");
        return;
      }
    }
    // A payment was started and the app has not seen it confirmed yet: keep waiting for the server's word.
    if (confirmRef.current === "waiting" || resumableAwaitingPayment()) {
      setConfirm((current) => (current === "idle" || current === "late" ? "waiting" : current));
      setRound((current) => current + 1);
    }
  }, [accountId]);

  useFocusEffect(
    useCallback(() => {
      if (signedIn) void load();
    }, [signedIn, load]),
  );

  // payOS opens in the phone's browser and sends the learner back to the website, not to this app: so when the app comes
  // back to the foreground, look at the plan again right away.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active" && (confirmRef.current === "waiting" || getAwaitingEntry() !== null)) void load();
    });
    return () => subscription.remove();
  }, [load]);

  // While waiting for the webhook: ask the server every 3 s for about a minute.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (confirm !== "waiting") return;
    let cancelled = false;
    const startedAt = Date.now();
    // Captured once: the baseline must not change (or vanish) while this wait runs.
    const before = getAwaitingPayment();
    if (!before) {
      // Nothing to compare against (should not happen): stop waiting rather than guess.
      const stop = setTimeout(() => setConfirm("idle"), 0);
      return () => clearTimeout(stop);
    }
    const tick = async () => {
      if (cancelled) return;
      const result = await getMyPlan();
      if (cancelled) return;
      if (result.ok) {
        setMine(result.data);
        if (premiumActivated(before, result.data)) {
          clearAwaitingPayment();
          setConfirm("activated");
          return;
        }
      }
      if (Date.now() - startedAt >= POLL_FOR_MS) {
        // Say "late" once; later visits do not start another wait unless the learner asks to check again.
        settleAwaitingPayment();
        setConfirm("late");
        return;
      }
      timerRef.current = setTimeout(() => void tick(), POLL_EVERY_MS);
    };
    timerRef.current = setTimeout(() => void tick(), POLL_EVERY_MS);
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [confirm, round]);

  if (state.status === "signed-out") return <Redirect href="/login" />;

  async function onBuy() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    // What the plan was before paying: a renewal is confirmed by the expiry moving on, not by the tier alone.
    const previous = getAwaitingEntry();
    markAwaitingPayment({ tier: mine?.tier ?? "FREE", until: mine?.premiumUntil ?? null }, accountId);
    const result = await startCheckout();
    setBusy(false);
    if (result.ok) {
      setAwaitingExpiry(result.data.expiresAt);
      setConfirm("waiting");
      setRound((current) => current + 1);
      return;
    }
    // The earlier payment (if any) is still being tracked: a failed new checkout does not erase it.
    restoreAwaitingPayment(previous);
    setFailure(result.failure);
  }

  const price = plans?.plan;
  const tier = mine?.tier ?? "FREE";
  const rows = plans ? comparisonRows(plans.caps) : [];

  let cta: { label: string; disabled: boolean } | null = null;
  if (price && signedIn && mine && tier !== "STAFF") {
    const unavailable = !plans?.purchasable || mine.canPurchase === false;
    cta = { label: unavailable ? "Thanh toán chưa sẵn sàng" : tier === "PREMIUM" ? `Gia hạn thêm ${price.days} ngày` : "Nâng cấp Premium", disabled: unavailable };
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.tint }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.brand}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <Stack.Screen options={{ title: "Premium" }} />

      <View style={{ gap: 4 }}>
        <Eyebrow>Premium</Eyebrow>
        <Text style={type.title}>Luyện nhiều hơn với AI mỗi ngày</Text>
        <Text style={type.body}>Nhiều lượt giải thích đáp án, chấm Writing và Speaking, hỏi gia sư AI, cùng nhận xét tuần từ AI Coach dựa trên mục tiêu và kết quả của chính bạn.</Text>
        {mine ? <Text style={styles.status}>{planStatusLine(mine)}</Text> : null}
      </View>

      {confirm === "waiting" ? <Notice>Đang chờ xác nhận thanh toán… Ứng dụng sẽ tự cập nhật trong giây lát.</Notice> : null}
      {confirm === "activated" && mine?.premiumUntil ? <Notice tone="success">Premium đã kích hoạt đến {formatVnDate(mine.premiumUntil)}.</Notice> : null}
      {confirm === "late" ? (
        <View style={{ gap: space.xs }}>
          <Notice>
            Chưa nhận được xác nhận thanh toán. Nếu bạn đã chuyển khoản, hãy đợi thêm ít phút rồi kiểm tra lại. Nếu bạn thanh toán sau khi liên kết đã hết hạn, Premium sẽ không được kích hoạt và khoản tiền sẽ được hoàn lại thủ công cho bạn.
          </Notice>
          <Button
            label="Kiểm tra lại"
            variant="secondary"
            onPress={() => {
              reopenAwaitingPayment();
              setConfirm("waiting");
              setRound((current) => current + 1);
            }}
          />
        </View>
      ) : null}

      <Card>
        <Text style={type.heading}>Gói Miễn phí và Premium</Text>
        {plansFailed && !plans ? <Notice tone="danger">Chưa tải được bảng so sánh. Kéo xuống để thử lại.</Notice> : null}
        {!plans && !plansFailed ? <Loading /> : null}
        {rows.length ? (
          <View>
            <View style={[styles.row, styles.rowHead]}>
              <Text style={[styles.cellLabel, styles.headText]}>Tính năng</Text>
              <Text style={[styles.cell, styles.headText]}>Miễn phí</Text>
              <Text style={[styles.cell, styles.headText, { color: colors.brandInk }]}>Premium</Text>
            </View>
            {rows.map((row) => (
              <View key={row.feature} style={styles.row}>
                <Text style={styles.cellLabel}>{row.label}</Text>
                <Text style={styles.cell}>{row.free}</Text>
                <Text style={[styles.cell, styles.premiumCell]}>{row.premium}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <Card tone="brand">
        {price ? (
          <>
            <Text style={styles.price}>
              {formatPrice(price.priceVnd)} <Text style={styles.per}>/ {price.days} ngày</Text>
            </Text>
            <Text style={type.small}>
              Mua thêm khi đang còn hạn sẽ cộng nối tiếp {price.days} ngày vào thời hạn hiện tại. Hết hạn, tài khoản trở về gói Miễn phí; dữ liệu học của bạn vẫn còn nguyên.
            </Text>
          </>
        ) : (
          <Text style={type.small}>Đang tải giá…</Text>
        )}

        {tier === "STAFF" ? <Notice tone="success">Tài khoản của bạn đã gồm Premium. Bạn không cần mua thêm.</Notice> : null}
        {cta ? <Button label={busy ? "Đang mở trang thanh toán…" : cta.label} onPress={() => void onBuy()} loading={busy} disabled={cta.disabled || confirm === "waiting"} /> : null}
        {cta && !cta.disabled ? <Text style={type.small}>Trang thanh toán payOS (VietQR) sẽ mở trong trình duyệt. Thanh toán xong, hãy quay lại ứng dụng — gói của bạn sẽ tự cập nhật.</Text> : null}
        {failure ? <Notice tone="danger">{CHECKOUT_FAILURE_TEXT[failure]}</Notice> : null}

        <Text style={type.small}>
          Thanh toán qua payOS (VietQR). Liên kết thanh toán có hiệu lực 15 phút. Nếu bạn chuyển khoản sau khi liên kết đã hết hạn, Premium sẽ không được kích hoạt và khoản tiền sẽ được hoàn lại thủ công. Xem thêm{" "}
          <Text style={styles.link} onPress={() => void Linking.openURL(`${WEB_BASE_URL}/terms`)} accessibilityRole="link">
            Điều khoản sử dụng
          </Text>
          .
        </Text>
      </Card>
      <Pressable accessibilityRole="button" onPress={() => void load()} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
        <Text style={styles.link}>Tải lại gói của tôi</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, paddingBottom: 100, gap: space.md },
  status: { alignSelf: "flex-start", marginTop: 6, fontSize: 13, fontWeight: "800", color: colors.brandInk, backgroundColor: colors.brandSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, overflow: "hidden" },
  row: { flexDirection: "row", gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, alignItems: "center" },
  rowHead: { borderTopWidth: 0, paddingTop: 0 },
  headText: { fontSize: 12, fontWeight: "800", color: colors.textFaint, textTransform: "uppercase" },
  cellLabel: { flex: 1.6, fontSize: 13, color: colors.text },
  cell: { flex: 1, fontSize: 13, color: colors.textMuted },
  premiumCell: { fontWeight: "800", color: colors.brandInk },
  price: { fontSize: 32, fontWeight: "800", color: colors.brandInk },
  per: { fontSize: 15, fontWeight: "600", color: colors.textMuted },
  link: { fontSize: 14, fontWeight: "700", color: colors.brandStrong },
});
