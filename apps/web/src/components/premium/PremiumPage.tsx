"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getMyPlan, getPlans, startCheckout, type MyPlan, type PremiumFailure, type PremiumPlans } from "../../lib/api/premiumClient";
import { comparisonRows, formatDate, formatPrice, planStatusLine, returnState } from "../../lib/premium/premiumLabels";
import { useAccount } from "../auth/AccountProvider";
import { ProductShell } from "../layout/ProductShell";
import styles from "./Premium.module.css";

const BEFORE_KEY = "iw-premium-before";
const POLL_EVERY_MS = 3_000;
const POLL_FOR_MS = 60_000;

const FAILURE_TEXT: Record<PremiumFailure, string> = {
  not_authenticated: "Hãy đăng nhập để nâng cấp.",
  unavailable: "Thanh toán chưa sẵn sàng. Bạn thử lại sau nhé.",
  included: "Tài khoản của bạn đã gồm Premium, không cần mua thêm.",
  max_ahead: "Premium của bạn đã kéo dài hơn một năm. Hãy quay lại gia hạn khi gần hết hạn nhé.",
  too_many: "Bạn đã mở quá nhiều liên kết thanh toán. Thử lại sau ít phút nhé.",
  network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
  unexpected: "Chưa mở được trang thanh toán. Bạn thử lại sau nhé.",
};

function readBefore(): { tier: string; until: string | null } | null {
  try {
    const raw = window.sessionStorage.getItem(BEFORE_KEY);
    window.sessionStorage.removeItem(BEFORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tier?: unknown; until?: unknown };
    return typeof parsed.tier === "string" ? { tier: parsed.tier, until: typeof parsed.until === "string" ? parsed.until : null } : null;
  } catch {
    return null;
  }
}

type Confirm = "idle" | "cancelled" | "waiting" | "activated" | "late";

/**
 * "Premium" — what it costs, what each plan gets, and the way to buy it (payOS, VietQR). Coming back from payOS only
 * ever shows "waiting for confirmation": the page checks the server's own plan, never the address, before saying
 * Premium is on.
 */
export function PremiumPage() {
  const { state } = useAccount();
  const signedIn = state.status === "signed-in";
  const [plans, setPlans] = useState<PremiumPlans | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);
  const [mine, setMine] = useState<MyPlan | null>(null);
  const [confirm, setConfirm] = useState<Confirm>("idle");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PremiumFailure | null>(null);
  // The expiry the learner had before paying: a renewal is confirmed by the date moving on, not by the tier alone.
  const before = useRef<{ tier: string; until: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getPlans().then((result) => {
      if (cancelled) return;
      if (result.ok) setPlans(result.data);
      else setPlansFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMine = useCallback(async (): Promise<MyPlan | null> => {
    const result = await getMyPlan();
    return result.ok ? result.data : null;
  }, []);

  // Read the plan once the account is known; handle the return from payOS (then clean the address).
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const returned = returnState(new URLSearchParams(window.location.search));
    if (returned !== "none") window.history.replaceState(null, "", "/premium");
    void loadMine().then((plan) => {
      if (cancelled) return;
      setMine(plan);
      if (returned === "cancelled") setConfirm("cancelled");
      else if (returned === "confirming") {
        // A plan that was already running only counts as "activated" once its expiry moves past where it stood when the
        // learner left. That is remembered at checkout; if it is gone (another browser), the first answer is the reference.
        before.current = readBefore() ?? { tier: plan?.tier ?? "FREE", until: plan?.premiumUntil ?? null };
        setConfirm("waiting");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn, loadMine]);

  // While waiting for the webhook: ask the server every 3 s for about a minute.
  useEffect(() => {
    if (confirm !== "waiting") return;
    let cancelled = false;
    const startedAt = Date.now();
    const tick = async () => {
      if (cancelled) return;
      const plan = await loadMine();
      if (cancelled) return;
      if (plan) {
        setMine(plan);
        const reference = before.current;
        const moved = plan.tier === "PREMIUM" && (!reference || reference.tier !== "PREMIUM" || (plan.premiumUntil ?? "") > (reference.until ?? ""));
        if (moved) {
          setConfirm("activated");
          return;
        }
      }
      if (Date.now() - startedAt >= POLL_FOR_MS) {
        setConfirm("late");
        return;
      }
      timer = setTimeout(() => void tick(), POLL_EVERY_MS);
    };
    let timer: ReturnType<typeof setTimeout> = setTimeout(() => void tick(), POLL_EVERY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [confirm, loadMine]);

  async function onBuy() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      window.sessionStorage.setItem(BEFORE_KEY, JSON.stringify({ tier: mine?.tier ?? "FREE", until: mine?.premiumUntil ?? null }));
    } catch {
      // Private mode: the first answer after the return is the fallback reference.
    }
    const result = await startCheckout();
    // On success the browser is already leaving for the payment page; keep the button locked.
    if (!result.ok) {
      setFailure(result.failure);
      setBusy(false);
    }
  }

  const price = plans?.plan;
  const tier = mine?.tier ?? "FREE";
  const rows = plans ? comparisonRows(plans.caps) : [];

  let cta: { label: string; disabled: boolean } | null = null;
  if (price && signedIn && tier !== "STAFF") {
    const unavailable = !plans?.purchasable || mine?.canPurchase === false;
    cta = { label: unavailable ? "Thanh toán chưa sẵn sàng" : tier === "PREMIUM" ? `Gia hạn thêm ${price.days} ngày` : "Nâng cấp Premium", disabled: unavailable || busy };
  }

  return (
    <ProductShell>
      <main className={styles.page}>
        <section className={styles.hero}>
          <p className={styles.kicker}>Premium</p>
          <h1 className={styles.title}>Luyện nhiều hơn với AI mỗi ngày</h1>
          <p className={styles.lead}>Nhiều lượt giải thích đáp án, chấm Writing và Speaking, hỏi gia sư AI, cùng nhận xét tuần từ AI Coach dựa trên mục tiêu và kết quả của chính bạn.</p>
          {signedIn && mine ? <span className={styles.status}>{planStatusLine(mine)}</span> : null}
        </section>

        {confirm === "cancelled" ? <p className={`${styles.banner} ${styles.bannerInfo}`}>Bạn đã huỷ thanh toán. Nếu đã lỡ chuyển khoản, khoản tiền sẽ được xử lý theo hướng dẫn bên dưới.</p> : null}
        {confirm === "waiting" ? (
          <p className={`${styles.banner} ${styles.bannerInfo}`} role="status">
            Đang chờ xác nhận thanh toán… Trang sẽ tự cập nhật trong giây lát.
          </p>
        ) : null}
        {confirm === "activated" && mine?.premiumUntil ? (
          <p className={`${styles.banner} ${styles.bannerOk}`} role="status">
            Premium đã kích hoạt đến {formatDate(mine.premiumUntil)}.
          </p>
        ) : null}
        {confirm === "late" ? (
          <p className={`${styles.banner} ${styles.bannerWarn}`} role="status">
            Chưa nhận được xác nhận thanh toán. Nếu bạn đã chuyển khoản, hãy tải lại trang sau ít phút. Nếu bạn thanh toán sau khi liên kết đã hết hạn, Premium sẽ không được kích hoạt và khoản tiền sẽ được hoàn lại thủ công cho bạn.
          </p>
        ) : null}

        <div className={styles.layout}>
          <section className={styles.panel} aria-labelledby="premium-compare">
            <h2 id="premium-compare" className={styles.panelTitle}>
              Gói Miễn phí và Premium
            </h2>
            {plansFailed ? <p className={styles.error}>Chưa tải được bảng so sánh. Bạn tải lại trang giúp mình nhé.</p> : null}
            {rows.length ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <caption>So sánh số lượt AI mỗi ngày giữa gói Miễn phí và Premium</caption>
                  <thead>
                    <tr>
                      <th scope="col">Tính năng</th>
                      <th scope="col">Miễn phí</th>
                      <th scope="col">Premium</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.feature}>
                        <th scope="row">{row.label}</th>
                        <td>{row.free}</td>
                        <td className={styles.premiumCell}>{row.premium}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : plansFailed ? null : (
              <p className={styles.note} aria-busy="true">
                Đang tải…
              </p>
            )}
          </section>

          <aside className={styles.priceCard} aria-label="Giá Premium">
            {price ? (
              <>
                <p className={styles.price}>
                  {formatPrice(price.priceVnd)} <span className={styles.per}>/ {price.days} ngày</span>
                </p>
                <p className={styles.note}>Mua thêm khi đang còn hạn sẽ cộng nối tiếp {price.days} ngày vào thời hạn hiện tại. Hết hạn, tài khoản trở về gói Miễn phí; dữ liệu học của bạn vẫn còn nguyên.</p>
              </>
            ) : (
              <p className={styles.note}>Đang tải giá…</p>
            )}

            {tier === "STAFF" ? <p className={`${styles.banner} ${styles.bannerOk}`}>Tài khoản của bạn đã gồm Premium. Bạn không cần mua thêm.</p> : null}
            {state.status === "signed-out" ? (
              <Link href="/login" className={styles.cta}>
                Đăng nhập để nâng cấp
              </Link>
            ) : null}
            {cta ? (
              <button type="button" className={styles.cta} disabled={cta.disabled} onClick={() => void onBuy()}>
                {busy ? "Đang mở trang thanh toán…" : cta.label}
              </button>
            ) : null}
            {failure ? (
              <p className={styles.error} role="alert">
                {FAILURE_TEXT[failure]}
              </p>
            ) : null}

            <p className={styles.fine}>
              Thanh toán qua payOS (VietQR). Liên kết thanh toán có hiệu lực 15 phút. Nếu bạn chuyển khoản sau khi liên kết đã hết hạn, Premium sẽ không được kích hoạt và khoản tiền sẽ được hoàn lại thủ công. Xem thêm{" "}
              <Link href="/terms">Điều khoản sử dụng</Link>.
            </p>
          </aside>
        </div>
      </main>
    </ProductShell>
  );
}
