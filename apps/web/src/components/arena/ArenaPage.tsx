"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { ArenaHero, HowItWorks, ModeTiles, SearchingPanel } from "./ArenaLobby";
import {
  avatarSrc,
  connectArena,
  getLive,
  getMyArena,
  MODE_LABELS,
  type Ack,
  type ArenaMode,
  type LiveQuestion,
  type MatchEnd,
  type MatchResult,
  type MatchSnapshot,
  type MyArena,
  type Player,
  type Reveal,
} from "../../lib/api/arenaClient";
import styles from "./Arena.module.css";

type View =
  | { kind: "lobby" }
  | { kind: "searching"; mode: ArenaMode; since: number }
  | { kind: "match"; match: MatchSnapshot }
  | {
      kind: "result";
      end: MatchEnd;
      players: MatchSnapshot["players"];
      me: string;
    };

const RESULT_TEXT: Record<MatchResult, string> = {
  WIN: "Chiến thắng!",
  LOSS: "Thua rồi",
  DRAW: "Hoà",
};

export function PlayerAvatar({ player, size = 40 }: { player: { displayName: string; avatarUrl: string | null }; size?: number }) {
  const src = avatarSrc(player);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  // eslint-disable-next-line @next/next/no-img-element -- served by the API, not by next/image
  if (src) return <img src={src} alt="" className={styles.avatar} style={style} />;
  return (
    <span className={styles.avatar} style={style} aria-hidden="true">
      {player.displayName.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * ARN-01 — /arena: the lobby, the queue, the live match and its result, on
 * one page held together by one socket. The server runs the clock; this
 * page only shows it and sends the learner's choices.
 */
export function ArenaPage() {
  const { state: account } = useAccount();
  const signedIn = account.status === "signed-in";
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: "lobby" });
  const [question, setQuestion] = useState<LiveQuestion | null>(null);
  const [myChoice, setMyChoice] = useState<number | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [answeredBy, setAnsweredBy] = useState<Set<string>>(new Set());
  const [away, setAway] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [me, setMe] = useState<MyArena | null>(null);
  const [live, setLive] = useState<{
    waiting: Record<ArenaMode, number>;
    playing: number;
  } | null>(null);

  const refreshMe = useCallback(() => {
    void getMyArena().then((result) => {
      if (result.ok) setMe(result.data);
    });
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    refreshMe();
    const socket = connectArena();
    socketRef.current = socket;

    const startMatch = (match: MatchSnapshot) => {
      setView({ kind: "match", match });
      setQuestion(match.question);
      setMyChoice(match.answeredIndex !== null ? -1 : null);
      setReveal(null);
      setAnsweredBy(new Set());
      setAway(null);
    };

    socket.on("arena:ready", () => {
      setConnected(true);
      setError(null);
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("arena:error", (payload: { message: string }) => setError(payload.message));
    socket.on("connect_error", () => setError("Không kết nối được Arena. Hãy kiểm tra mạng và tải lại trang."));
    socket.on("match:found", startMatch);
    socket.on("match:state", startMatch);
    socket.on("match:question", (payload: LiveQuestion) => {
      setQuestion(payload);
      setMyChoice(null);
      setReveal(null);
      setAnsweredBy(new Set());
      setView((current) =>
        current.kind === "match"
          ? {
              kind: "match",
              match: {
                ...current.match,
                phase: "question",
                phaseEndsAt: payload.closesAt,
              },
            }
          : current,
      );
    });
    socket.on("match:answered", (payload: { index: number; userId: string }) => setAnsweredBy((current) => new Set(current).add(payload.userId)));
    socket.on("match:reveal", (payload: Reveal) => {
      setReveal(payload);
      setView((current) =>
        current.kind === "match"
          ? {
              kind: "match",
              match: {
                ...current.match,
                phase: "reveal",
                players: current.match.players.map((player) => ({
                  ...player,
                  score: payload.players.find((entry) => entry.id === player.id)?.score ?? player.score,
                })),
              },
            }
          : current,
      );
    });
    socket.on("match:opponent-away", (payload: { userId: string }) => setAway(payload.userId));
    socket.on("match:opponent-back", () => setAway(null));
    socket.on("match:end", (payload: MatchEnd) => {
      setView((current) =>
        current.kind === "match"
          ? {
              kind: "result",
              end: payload,
              players: current.match.players,
              me: current.match.me,
            }
          : current,
      );
      setQuestion(null);
      refreshMe();
    });
    socket.on("match:closed", () => {
      setView({ kind: "lobby" });
      setQuestion(null);
    });

    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearInterval(tick);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [signedIn, refreshMe]);

  const inLobby = view.kind === "lobby" || view.kind === "searching";
  useEffect(() => {
    if (!inLobby) return;
    let cancelled = false;
    const load = () =>
      void getLive().then((result) => {
        if (!cancelled && result.ok) setLive(result.data);
      });
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [inLobby]);

  const send = async (event: string, payload?: unknown): Promise<Ack> => {
    const socket = socketRef.current;
    if (!socket) return { ok: false, code: "OFFLINE", message: "Chưa kết nối." };
    try {
      return (await socket.timeout(8000).emitWithAck(event, payload)) as Ack;
    } catch {
      return { ok: false, code: "TIMEOUT", message: "Máy chủ không phản hồi." };
    }
  };

  const findOpponent = async (mode: ArenaMode) => {
    setError(null);
    const ack = await send("queue:join", { mode });
    if (!ack.ok) setError(ack.code === "NO_QUESTIONS" ? "Chưa đủ câu hỏi cho chế độ này." : ack.message);
    else if (ack.status === "queued") setView({ kind: "searching", mode, since: now });
  };

  const practice = async (mode: ArenaMode) => {
    setError(null);
    await send("queue:leave");
    const ack = await send("practice:start", { mode });
    if (!ack.ok) setError(ack.message);
  };

  const cancelSearch = async () => {
    await send("queue:leave");
    setView({ kind: "lobby" });
  };

  const choose = async (choice: number) => {
    if (view.kind !== "match" || !question || myChoice !== null || reveal) return;
    setMyChoice(choice);
    const ack = await send("match:answer", {
      matchId: view.match.matchId,
      index: question.index,
      choice,
    });
    if (!ack.ok || ack.accepted === false) setMyChoice(-1);
  };

  const leave = async () => {
    if (view.kind !== "match") return;
    const ranked = view.match.players.length > 1;
    if (ranked && !window.confirm("Rời trận bây giờ sẽ bị tính là thua. Bạn chắc chứ?")) return;
    await send("match:forfeit", { matchId: view.match.matchId });
  };

  return (
    <ProductShell>
      <div className={styles.page}>
        <div className={styles.container}>
          {view.kind === "match" ? (
            <MatchView match={view.match} question={question} myChoice={myChoice} reveal={reveal} answeredBy={answeredBy} away={away} now={now} onChoose={choose} onLeave={leave} />
          ) : view.kind === "result" ? (
            <ResultView end={view.end} players={view.players} me={view.me} onAgain={() => setView({ kind: "lobby" })} />
          ) : (
            <>
              {account.status === "signed-out" ? (
                <section className={styles.signedOut}>
                  <p className={styles.eyebrow}>⚔️ IELTS Arena</p>
                  <h1 className={styles.h1}>Đấu từ vựng 1v1</h1>
                  <p className={styles.lead}>10 câu · 15 giây mỗi câu · đúng và nhanh hơn đối thủ để thắng, rồi leo bảng xếp hạng Elo.</p>
                  <div className={styles.actions}>
                    <Link href="/login" className={styles.primary}>
                      Đăng nhập để vào trận
                    </Link>
                    <Link href="/leaderboard" className={styles.secondary}>
                      Xem bảng xếp hạng
                    </Link>
                  </div>
                </section>
              ) : null}
              {error ? <p className={`${styles.error} mb-4`}>{error}</p> : null}

              {signedIn && account.status === "signed-in" ? (
                <>
                  {view.kind === "searching" ? (
                    <SearchingPanel
                      mode={view.mode}
                      seconds={Math.max(0, Math.floor((now - view.since) / 1000))}
                      name={account.account.displayName || "Bạn"}
                      avatarUrl={account.account.avatarUrl}
                      onCancel={cancelSearch}
                      onPractice={() => practice(view.mode)}
                    />
                  ) : (
                    <>
                      <ArenaHero
                        me={me}
                        name={account.account.displayName || "Bạn"}
                        avatarUrl={account.account.avatarUrl}
                        live={live}
                        connected={connected}
                        onPlay={() => findOpponent("VOCAB_DUEL")}
                      />
                      <ModeTiles connected={connected} live={live} onRanked={findOpponent} onPractice={practice} />
                      <HowItWorks />
                    </>
                  )}
                  <RecentMatches me={me} />
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </ProductShell>
  );
}

function ResultBadge({ result, voided = false }: { result: MatchResult | null; voided?: boolean }) {
  if (voided) return <span className={`${styles.badge} ${styles.badgeDraw}`}>Không tính xếp hạng</span>;
  if (!result) return <span className={`${styles.badge} ${styles.badgeDraw}`}>Luyện tập</span>;
  const tone = result === "WIN" ? styles.badgeWin : result === "LOSS" ? styles.badgeLoss : styles.badgeDraw;
  return <span className={`${styles.badge} ${tone}`}>{result === "WIN" ? "Thắng" : result === "LOSS" ? "Thua" : "Hoà"}</span>;
}

function RecentMatches({ me }: { me: MyArena | null }) {
  if (!me || me.recent.length === 0) return null;
  return (
    <div className={`${styles.card} mt-6`}>
      <p className={styles.cardTitle}>Trận gần đây</p>
      <div className={`${styles.recent} mt-3`}>
        {me.recent.map((match) => (
          <div key={match.matchId} className={styles.recentRow}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <ResultBadge result={match.result} voided={match.endReason === "no_answers"} />
              {match.opponent ? `vs ${match.opponent.displayName}` : "Luyện tập"} · {match.score} điểm
              {match.delta !== null ? <strong style={{ color: match.delta >= 0 ? "#047857" : "#be123c" }}>{match.delta >= 0 ? `+${match.delta}` : match.delta}</strong> : null}
            </span>
            <Link href={`/arena/matches/${match.matchId}`} className={styles.link}>
              Xem lại
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

function MatchView({
  match,
  question,
  myChoice,
  reveal,
  answeredBy,
  away,
  now,
  onChoose,
  onLeave,
}: {
  match: MatchSnapshot;
  question: LiveQuestion | null;
  myChoice: number | null;
  reveal: Reveal | null;
  answeredBy: Set<string>;
  away: string | null;
  now: number;
  onChoose: (choice: number) => void;
  onLeave: () => void;
}) {
  const meFirst = [...match.players].sort((a) => (a.id === match.me ? -1 : 1));
  const [mine, theirs] = meFirst;
  const remaining = question && !reveal ? Math.max(0, question.closesAt - now) : 0;
  const share = question ? Math.min(100, (remaining / 15_000) * 100) : 0;

  const optionClass = (index: number) => {
    if (reveal) {
      if (index === reveal.answer) return `${styles.option} ${styles.optionRight}`;
      if (index === myChoice) return `${styles.option} ${styles.optionWrong}`;
      return styles.option;
    }
    return index === myChoice ? `${styles.option} ${styles.optionChosen}` : styles.option;
  };

  return (
    <div className={styles.card}>
      {match.phase === "countdown" || !question ? null : (
        <div className={styles.scoreboard}>
          <PlayerBox player={mine} answered={answeredBy.has(mine.id)} />
          <span className={styles.versus}>VS</span>
          {theirs ? (
            <PlayerBox player={theirs} answered={answeredBy.has(theirs.id)} right />
          ) : (
            <span className={styles.hint} style={{ textAlign: "right" }}>
              Luyện tập một mình
            </span>
          )}
        </div>
      )}
      {away && away !== match.me ? <p className={`${styles.notice} mt-3`}>Đối thủ mất kết nối. Nếu không quay lại trong 20 giây, bạn thắng.</p> : null}

      {match.phase === "countdown" || !question ? (
        <div className={styles.versusSplash}>
          <div className={`${styles.versusSide} ${styles.versusLeft}`}>
            <PlayerAvatar player={mine} size={72} />
            <span className={styles.versusName}>{mine.displayName}</span>
            <span className={styles.versusElo}>Elo {mine.rating}</span>
          </div>
          <div className={styles.versusCenter}>
            <span className={styles.versusWord}>VS</span>
            <span key={Math.ceil((match.phaseEndsAt - now) / 1000)} className={styles.versusCount}>
              {Math.max(1, Math.ceil((match.phaseEndsAt - now) / 1000))}
            </span>
          </div>
          <div className={`${styles.versusSide} ${styles.versusRight}`}>
            {theirs ? <PlayerAvatar player={theirs} size={72} /> : <span className={styles.versusSolo}>🎯</span>}
            <span className={styles.versusName}>{theirs ? theirs.displayName : "Luyện tập"}</span>
            <span className={styles.versusElo}>{theirs ? `Elo ${theirs.rating}` : "Không tính Elo"}</span>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.row} style={{ marginTop: "1rem" }}>
            <span className={styles.cardTitle}>
              Câu {question.index + 1}/{question.total} · {MODE_LABELS[match.mode].title}
              {match.rated ? " · Xếp hạng" : match.players.length > 1 ? " · Giao hữu" : ""}
            </span>
            <span className={styles.hint}>{reveal ? "Đáp án" : `${Math.ceil(remaining / 1000)} giây`}</span>
          </div>
          <div className={styles.timerTrack} aria-hidden="true">
            <div
              className={`${styles.timerFill} ${remaining < 5000 ? styles.timerLow : ""}`}
              style={{
                width: `${reveal ? 0 : share}%`,
                transition: reveal ? "none" : undefined,
              }}
            />
          </div>
          <p className={styles.prompt}>{question.prompt}</p>
          <div className={styles.options}>
            {question.options.map((option, index) => (
              <button key={`${question.index}-${index}`} type="button" className={optionClass(index)} disabled={myChoice !== null || Boolean(reveal)} onClick={() => onChoose(index)}>
                {option}
              </button>
            ))}
          </div>
          {reveal ? <p className={styles.explanation}>{reveal.explanation}</p> : myChoice !== null && match.players.length > 1 ? <p className={`${styles.hint} mt-3`}>Đã chọn — chờ đối thủ…</p> : null}
        </>
      )}
      <div className={styles.row} style={{ marginTop: "1.25rem" }}>
        <span className={styles.hint}>
          {match.rated ? "Trận xếp hạng: kết quả thay đổi Elo." : match.players.length > 1 ? "Trận giao hữu: hai bạn đã đấu đủ số trận xếp hạng hôm nay." : "Luyện tập không tính Elo."}
        </span>
        <button type="button" className={styles.secondary} onClick={onLeave}>
          Rời trận
        </button>
      </div>
    </div>
  );
}

function PlayerBox({ player, answered, right = false }: { player: Player & { score: number }; answered: boolean; right?: boolean }) {
  return (
    <div className={`${styles.player} ${right ? styles.playerRight : ""}`}>
      <PlayerAvatar player={player} />
      <div style={{ minWidth: 0 }}>
        <p className={styles.playerName}>{player.displayName}</p>
        <p className={styles.playerMeta}>
          Elo {player.rating}
          {answered ? (
            <span className={styles.answeredDot} title="Đã trả lời">
              {" "}
              ✓
            </span>
          ) : null}
        </p>
      </div>
      <span className={styles.playerScore}>{player.score}</span>
    </div>
  );
}

const seconds = (ms: number) => `${(ms / 1000).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} giây`;

type Tally = MatchEnd["players"][number];

/** Says why the match went the way it did: right answers first, then time on them. */
function decisionLine(mine: Tally, theirs: Tally, theirName: string): string {
  if (mine.correct !== theirs.correct) return `Thắng thua tính theo số câu đúng trước: ${mine.correct} so với ${theirs.correct}.`;
  if (mine.correctMs === theirs.correctMs) return `Cùng ${mine.correct} câu đúng và cùng thời gian đến từng mili-giây — hoà.`;
  const gap = seconds(Math.abs(mine.correctMs - theirs.correctMs));
  return mine.correctMs < theirs.correctMs ? `Cùng ${mine.correct} câu đúng — bạn trả lời nhanh hơn ${gap}.` : `Cùng ${mine.correct} câu đúng — ${theirName} trả lời nhanh hơn ${gap}.`;
}

function TallyColumn({ label, correct, correctMs, total, score, winner }: { label: string; correct: number; correctMs: number; total: number; score: number; winner: boolean }) {
  return (
    <div className={`${styles.tallyColumn} ${winner ? styles.tallyWinner : ""}`}>
      <span className={styles.tallyName}>
        {winner ? "👑 " : ""}
        {label}
      </span>
      <span className={styles.tallyCorrect}>
        {correct}/{total}
        <small> câu đúng</small>
      </span>
      <span className={styles.tallyTime}>⏱ {seconds(correctMs)} cho các câu đúng</span>
      <span className={styles.tallyScore}>{score} điểm</span>
    </div>
  );
}

function ResultView({ end, players, me, onAgain }: { end: MatchEnd; players: MatchSnapshot["players"]; me: string; onAgain: () => void }) {
  const mine = end.players.find((player) => player.id === me);
  const opponent = end.players.find((player) => player.id !== me);
  const opponentInfo = players.find((player) => player.id === opponent?.id);
  const result = mine?.result ?? null;
  const delta = mine && mine.ratingAfter !== null && mine.ratingBefore !== null ? mine.ratingAfter - mine.ratingBefore : null;

  return (
    <div className={styles.card} style={{ textAlign: "center" }}>
      <p className={styles.eyebrow}>Kết thúc trận</p>
      <p className={`${styles.resultTitle} ${result === "WIN" ? styles.win : result === "LOSS" ? styles.loss : styles.draw}`} style={{ marginTop: "0.5rem" }}>
        {end.voided ? "Trận không tính xếp hạng" : result ? RESULT_TEXT[result] : "Hoàn thành luyện tập"}
      </p>
      {end.voided ? <p className={styles.hint}>Trận không tính xếp hạng vì không ai trả lời câu nào. Elo của hai bạn không đổi và trận này không tính vào số trận xếp hạng hôm nay.</p> : null}
      {end.reason === "forfeit" && !end.voided ? <p className={styles.hint}>{end.forfeitedBy === me ? "Bạn đã rời trận." : "Đối thủ đã rời trận."}</p> : null}
      <div className={styles.tally}>
        <TallyColumn label="Bạn" correct={mine?.correct ?? 0} correctMs={mine?.correctMs ?? 0} total={end.total} score={mine?.score ?? 0} winner={result === "WIN"} />
        {opponent && opponentInfo ? (
          <TallyColumn label={opponentInfo.displayName} correct={opponent.correct} correctMs={opponent.correctMs} total={end.total} score={opponent.score} winner={opponent.result === "WIN"} />
        ) : null}
      </div>
      {mine && opponent && end.reason === "complete" && !end.voided ? <p className={styles.hint}>{decisionLine(mine, opponent, opponentInfo?.displayName ?? "Đối thủ")}</p> : null}
      {delta !== null ? (
        <p
          className={styles.delta}
          style={{
            marginTop: "0.6rem",
            color: delta >= 0 ? "#047857" : "#be123c",
          }}
        >
          Elo {mine?.ratingBefore} → {mine?.ratingAfter} ({delta >= 0 ? `+${delta}` : delta})
        </p>
      ) : (
        <p className={styles.hint} style={{ marginTop: "0.6rem" }}>
          {opponent ? "Trận giao hữu — Elo không đổi." : "Luyện tập không tính Elo."}
        </p>
      )}
      <div className={styles.actions} style={{ justifyContent: "center" }}>
        <Link href={`/arena/matches/${end.matchId}`} className={styles.secondary}>
          Xem lại câu hỏi
        </Link>
        <button type="button" className={styles.primary} onClick={onAgain}>
          Chơi tiếp
        </button>
      </div>
    </div>
  );
}
