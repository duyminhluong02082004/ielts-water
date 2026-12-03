import { io, type Socket } from "socket.io-client";
import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for the Arena (ARN-01) and the leaderboard (LDR-01).
 * Questions arrive without their answers; scores and ratings come from the
 * server. The socket rides the same origin as the rest of the API (the
 * website's proxy), so the session cookie goes with it.
 */

export type ArenaMode = "VOCAB_DUEL" | "GAP_FILL";
export type MatchResult = "WIN" | "LOSS" | "DRAW";

export type Player = { id: string; displayName: string; avatarUrl: string | null; rating: number; score?: number };

export type LiveQuestion = { index: number; total: number; prompt: string; options: string[]; closesAt: number };

export type MatchSnapshot = {
  matchId: string;
  mode: ArenaMode;
  rated: boolean;
  total: number;
  phase: "countdown" | "question" | "reveal" | "finished";
  phaseEndsAt: number;
  me: string;
  players: (Player & { score: number })[];
  question: LiveQuestion | null;
  answeredIndex: number | null;
};

export type Reveal = {
  index: number;
  answer: number;
  explanation: string;
  players: { id: string; choice: number | null; correct: boolean; points: number; score: number }[];
};

export type MatchEnd = {
  matchId: string;
  rated: boolean;
  /** A rated match nobody answered: void, no result and no Elo change. */
  voided?: boolean;
  reason: "complete" | "forfeit";
  forfeitedBy: string | null;
  total: number;
  players: { id: string; score: number; correct: number; correctMs: number; result: MatchResult | null; ratingBefore: number | null; ratingAfter: number | null }[];
};

export type Ack = { ok: true; [key: string]: unknown } | { ok: false; code: string; message: string };

export type LeaderboardEntry = {
  rank: number;
  player: { id: string; displayName: string; avatarUrl: string | null };
  rating: number;
  peakRating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
};

export type MyArena = {
  rating: number;
  peakRating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  provisional: boolean;
  rank: number | null;
  recent: {
    matchId: string;
    mode: ArenaMode;
    rated: boolean;
    endedAt: string | null;
    endReason: string | null;
    score: number;
    correct: number;
    result: MatchResult | null;
    delta: number | null;
    opponent: { id: string; displayName: string; avatarUrl: string | null; score: number } | null;
  }[];
};

export type MatchReview = {
  id: string;
  mode: ArenaMode;
  rated: boolean;
  status: "FINISHED" | "ABANDONED";
  endedAt: string | null;
  endReason: string | null;
  players: { id: string; displayName: string; avatarUrl: string | null; isMe: boolean; score: number; correct: number; result: MatchResult | null; delta: number | null }[];
  questions: { index: number; prompt: string; options: string[]; answer: number; explanation: string; myChoice: number | null; correct: boolean; points: number }[];
};

export const MODE_LABELS: Record<ArenaMode, { title: string; description: string; icon: string }> = {
  VOCAB_DUEL: { title: "Vocabulary Duel", description: "Đọc định nghĩa, chọn đúng từ. 10 câu, 15 giây mỗi câu.", icon: "⚡" },
  GAP_FILL: { title: "Gap Fill", description: "Chọn từ còn thiếu trong câu ví dụ. 10 câu, 15 giây mỗi câu.", icon: "🧩" },
};

type Result<T> = { ok: true; data: T } | { ok: false; status: number | null };

async function get<T>(path: string): Promise<Result<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { credentials: "include" });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, status: null };
  }
}

export function getLeaderboard(page = 1): Promise<Result<{ page: number; pageSize: number; total: number; items: LeaderboardEntry[] }>> {
  return get(`/arena/leaderboard?page=${page}`);
}

export function getMyArena(): Promise<Result<MyArena>> {
  return get("/arena/me");
}

export function getMatchReview(matchId: string): Promise<Result<MatchReview>> {
  return get(`/arena/matches/${encodeURIComponent(matchId)}`);
}

/** One socket per page visit; the caller disconnects it on unmount. */
export function connectArena(): Socket {
  const base = getApiBaseUrl() || window.location.origin;
  // Long-polling first, upgraded to a WebSocket when the path allows it (the dev proxy may not).
  return io(base, { path: "/api/v1/arena/socket", addTrailingSlash: false, withCredentials: true });
}

export function avatarSrc(player: { avatarUrl: string | null } | null): string | null {
  return player?.avatarUrl ? `${getApiBaseUrl()}${player.avatarUrl}` : null;
}

export function getLive(): Promise<Result<{ waiting: Record<ArenaMode, number>; playing: number }>> {
  return get("/arena/live");
}

/**
 * Display tiers over the Elo number — a name and a colour are easier to care
 * about than 1240. Presentation only: the rating itself is the server's.
 */
export type Tier = { key: string; name: string; min: number; next: number | null; color: string; glow: string };

export const TIERS: Tier[] = [
  { key: "bronze", name: "Đồng", min: 0, next: 1100, color: "#b45309", glow: "rgba(217, 119, 6, 0.35)" },
  { key: "silver", name: "Bạc", min: 1100, next: 1300, color: "#64748b", glow: "rgba(148, 163, 184, 0.45)" },
  { key: "gold", name: "Vàng", min: 1300, next: 1500, color: "#ca8a04", glow: "rgba(234, 179, 8, 0.45)" },
  { key: "platinum", name: "Bạch kim", min: 1500, next: 1700, color: "#0891b2", glow: "rgba(6, 182, 212, 0.45)" },
  { key: "diamond", name: "Kim cương", min: 1700, next: null, color: "#7c3aed", glow: "rgba(139, 92, 246, 0.5)" },
];

export function tierFor(rating: number): Tier {
  return [...TIERS].reverse().find((tier) => rating >= tier.min) ?? TIERS[0];
}
