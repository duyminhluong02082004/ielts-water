"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { avatarSrc, MODE_LABELS, tierFor, type ArenaMode, type MyArena } from "../../lib/api/arenaClient";
import styles from "./ArenaLobby.module.css";

/** A tier as a shield emblem: colour and glow from the tier, the rating underneath. */
export function TierEmblem({ rating, size = 88 }: { rating: number; size?: number }) {
  const tier = tierFor(rating);
  return (
    <div className={styles.emblem} style={{ "--tier": tier.color, "--tier-glow": tier.glow, width: size, height: size * 1.1 } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 80 88" className={styles.emblemShape}>
        <path d="M40 2 76 16v28c0 22-16 36-36 42C20 80 4 66 4 44V16Z" />
      </svg>
      <span className={styles.emblemText}>{tier.name}</span>
    </div>
  );
}

/**
 * The top of the lobby: a dark arena banner with the learner's tier, the
 * one big button (find a Vocabulary Duel), and how many people are really
 * waiting or playing now.
 */
export function ArenaHero({
  me,
  name,
  avatarUrl,
  live,
  connected,
  onPlay,
}: {
  me: MyArena | null;
  name: string;
  avatarUrl: string | null;
  live: { waiting: Record<ArenaMode, number>; playing: number } | null;
  connected: boolean;
  onPlay: () => void;
}) {
  const rating = me?.rating ?? 1200;
  const tier = tierFor(rating);
  const toNext = tier.next ? tier.next - rating : null;
  const span = tier.next ? tier.next - tier.min : 1;
  const progress = tier.next ? Math.min(100, Math.max(4, ((rating - tier.min) / span) * 100)) : 100;
  const waiting = live ? live.waiting.VOCAB_DUEL + live.waiting.GAP_FILL : 0;
  const src = avatarSrc({ avatarUrl });

  return (
    <section className={styles.hero}>
      <div className={styles.heroGlow} aria-hidden="true" />
      <div className={styles.heroGrid} aria-hidden="true" />
      <div className={styles.heroBody}>
        <div className={styles.heroText}>
          <p className={styles.heroKicker}>⚔️ IELTS Arena</p>
          <h1 className={styles.heroTitle}>Đấu từ vựng 1v1</h1>
          <p className={styles.heroLead}>10 câu · 15 giây mỗi câu · đúng và nhanh hơn đối thủ để thắng.</p>
          <div className={styles.heroActions}>
            <button type="button" className={styles.playButton} disabled={!connected} onClick={onPlay}>
              <span aria-hidden="true">⚔️</span> {connected ? "Vào trận ngay" : "Đang kết nối…"}
            </button>
            <Link href="/leaderboard" className={styles.heroLink}>
              🏆 Bảng xếp hạng
            </Link>
          </div>
          <p className={styles.live}>
            <span className={styles.liveDot} aria-hidden="true" />
            {live ? (
              <>
                {waiting > 0 ? <strong>{waiting} người đang tìm trận</strong> : "Chưa có ai đang chờ — vào trước, người sau sẽ ghép với bạn"}
                {live.playing > 0 ? ` · ${live.playing} người đang thi đấu` : ""}
              </>
            ) : (
              "Đang xem ai đang online…"
            )}
          </p>
        </div>

        <div className={styles.rankCard}>
          <TierEmblem rating={rating} />
          <div className={styles.rankInfo}>
            <div className={styles.rankWho}>
              {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
              {src ? <img src={src} alt="" className={styles.rankAvatar} /> : null}
              <span>{name}</span>
            </div>
            <p className={styles.rankRating}>
              {rating}
              <span> Elo{me?.provisional ? " · tạm tính" : ""}</span>
            </p>
            <div className={styles.tierTrack} aria-label={toNext ? `Còn ${toNext} điểm để lên hạng tiếp theo` : "Hạng cao nhất"}>
              <div className={styles.tierFill} style={{ width: `${progress}%`, background: tier.color }} />
            </div>
            <p className={styles.rankNext}>{toNext ? `Còn ${toNext} Elo để lên hạng tiếp` : "Hạng cao nhất"}</p>
            <div className={styles.rankStats}>
              <span>
                <strong>{me?.rank ? `#${me.rank}` : "—"}</strong> hạng
              </span>
              <span>
                <strong>{me?.wins ?? 0}</strong> thắng
              </span>
              <span>
                <strong>{me?.gamesPlayed ?? 0}</strong> trận
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const MODE_STYLE: Record<ArenaMode, { className: string; tag: string }> = {
  VOCAB_DUEL: { className: styles.modeDuel, tag: "Phổ biến" },
  GAP_FILL: { className: styles.modeGap, tag: "Ngữ cảnh" },
};

export function ModeTiles({
  connected,
  live,
  onRanked,
  onPractice,
}: {
  connected: boolean;
  live: { waiting: Record<ArenaMode, number> } | null;
  onRanked: (mode: ArenaMode) => void;
  onPractice: (mode: ArenaMode) => void;
}) {
  return (
    <div className={styles.modes}>
      {(Object.keys(MODE_LABELS) as ArenaMode[]).map((mode) => (
        <article key={mode} className={`${styles.mode} ${MODE_STYLE[mode].className}`}>
          <span className={styles.modeShine} aria-hidden="true" />
          <div className={styles.modeTop}>
            <span className={styles.modeIcon} aria-hidden="true">
              {MODE_LABELS[mode].icon}
            </span>
            <span className={styles.modeTag}>{MODE_STYLE[mode].tag}</span>
          </div>
          <h2 className={styles.modeTitle}>{MODE_LABELS[mode].title}</h2>
          <p className={styles.modeDesc}>{MODE_LABELS[mode].description}</p>
          {live && live.waiting[mode] > 0 ? <p className={styles.modeLive}>● {live.waiting[mode]} người đang chờ</p> : null}
          <div className={styles.modeActions}>
            <button type="button" className={styles.modeRanked} disabled={!connected} onClick={() => onRanked(mode)}>
              Đấu xếp hạng
            </button>
            <button type="button" className={styles.modePractice} disabled={!connected} onClick={() => onPractice(mode)}>
              Luyện tập
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

export function HowItWorks() {
  const steps = [
    { icon: "🎯", title: "Ghép đối thủ", text: "Người có Elo gần bạn nhất; chờ càng lâu, phạm vi càng rộng." },
    { icon: "⏱️", title: "10 câu, 15 giây", text: "Ai đúng nhiều câu hơn thắng. Bằng nhau thì ai trả lời các câu đúng nhanh hơn thắng." },
    { icon: "📈", title: "Lên hạng", text: "Thắng trận xếp hạng để tăng Elo, xem lại từng câu sau trận." },
  ];
  return (
    <ol className={styles.steps}>
      {steps.map((step, index) => (
        <li key={step.title} className={styles.step}>
          <span className={styles.stepIcon} aria-hidden="true">
            {step.icon}
          </span>
          <div>
            <p className={styles.stepTitle}>
              {index + 1}. {step.title}
            </p>
            <p className={styles.stepText}>{step.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Waiting for an opponent: a radar sweep, you on the left, a question mark on the right. */
export function SearchingPanel({
  mode,
  seconds,
  name,
  avatarUrl,
  onCancel,
  onPractice,
}: {
  mode: ArenaMode;
  seconds: number;
  name: string;
  avatarUrl: string | null;
  onCancel: () => void;
  onPractice: () => void;
}) {
  const src = avatarSrc({ avatarUrl });
  return (
    <section className={styles.searching}>
      <div className={styles.versusRow}>
        <div className={styles.slot}>
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
          {src ? <img src={src} alt="" className={styles.slotAvatar} /> : <span className={styles.slotAvatar}>{name.charAt(0).toUpperCase()}</span>}
          <span className={styles.slotName}>{name}</span>
        </div>
        <div className={styles.radar} aria-hidden="true">
          <span className={styles.radarRing} />
          <span className={`${styles.radarRing} ${styles.radarRingLate}`} />
          <span className={styles.radarSweep} />
          <span className={styles.radarVs}>VS</span>
        </div>
        <div className={styles.slot}>
          <span className={`${styles.slotAvatar} ${styles.slotUnknown}`}>?</span>
          <span className={styles.slotName}>Đang tìm…</span>
        </div>
      </div>
      <p className={styles.searchTitle}>Đang tìm đối thủ · {MODE_LABELS[mode].title}</p>
      <p className={styles.searchHint}>
        {seconds} giây · Chưa có ai? Luyện tập trong lúc chờ, hoặc rủ một người bạn vào cùng chế độ.
      </p>
      <div className={styles.searchActions}>
        <button type="button" className={styles.ghostButton} onClick={onCancel}>
          Huỷ tìm
        </button>
        <button type="button" className={styles.modeRanked} onClick={onPractice}>
          Luyện tập một mình
        </button>
      </div>
    </section>
  );
}
