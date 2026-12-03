import { io, type Socket } from "socket.io-client";
import { API_BASE_URL, api, type ApiResult } from "./api";

/**
 * MOB-11 — the Arena (ARN-01) and leaderboard (LDR-01) on the app. The same
 * /api/v1/arena routes and socket the website uses: questions arrive without
 * answers, and the server alone runs the clock, scores, decides the winner
 * and moves the Elo. The app only shows it and sends the learner's choices.
 */

export type ArenaMode = "VOCAB_DUEL" | "GAP_FILL";
export type MatchResult = "WIN" | "LOSS" | "DRAW";

export type Player = { id: string; displayName: string; avatarUrl: string | null; rating: number };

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

export type Tally = { id: string; score: number; correct: number; correctMs: number; result: MatchResult | null; ratingBefore: number | null; ratingAfter: number | null };

export type MatchEnd = { matchId: string; rated: boolean; voided?: boolean; reason: "complete" | "forfeit"; forfeitedBy: string | null; total: number; players: Tally[] };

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
  players: { id: string; displayName: string; avatarUrl: string | null; isMe: boolean; score: number; correct: number; correctMs: number; result: MatchResult | null; delta: number | null }[];
  questions: { index: number; prompt: string; options: string[]; answer: number; explanation: string; myChoice: number | null; correct: boolean; points: number }[];
};

export const MODE_LABELS: Record<ArenaMode, { title: string; description: string }> = {
  VOCAB_DUEL: { title: "Vocabulary Duel", description: "Đọc định nghĩa, chọn đúng từ. 10 câu, 15 giây mỗi câu." },
  GAP_FILL: { title: "Gap Fill", description: "Chọn từ còn thiếu trong câu ví dụ. 10 câu, 15 giây mỗi câu." },
};

/** The server's round length (arena.rules.ts), for the timer bar only. */
export const ROUND_MS = 15_000;

export const getLive = (): Promise<ApiResult<{ waiting: Record<ArenaMode, number>; playing: number }>> => api("/arena/live");
export const getMyArena = (): Promise<ApiResult<MyArena>> => api("/arena/me");
export const getLeaderboard = (page = 1): Promise<ApiResult<{ page: number; pageSize: number; total: number; items: LeaderboardEntry[] }>> => api(`/arena/leaderboard?page=${page}`);
export const getMatchReview = (matchId: string): Promise<ApiResult<MatchReview>> => api(`/arena/matches/${encodeURIComponent(matchId)}`);

/**
 * One socket per visit to the Arena screen. Auth is the session cookie on
 * the handshake: React Native's XHR (long-polling) and WebSocket share the
 * native cookie store on Android and iOS, and a browser sends its own. A
 * native client sends no Origin header, which the gateway accepts (it only
 * refuses an Origin that is not the website's).
 */
export function connectArena(): Socket {
  return io(API_BASE_URL, { path: "/api/v1/arena/socket", addTrailingSlash: false, withCredentials: true });
}

export function avatarPath(player: { avatarUrl: string | null } | null): string | null {
  return player?.avatarUrl ? `${API_BASE_URL}${player.avatarUrl}` : null;
}

/** Display tiers over the Elo number (presentation only; the rating is the server's). Same as the website. */
export type Tier = { key: string; name: string; min: number; next: number | null; color: string };

export const TIERS: Tier[] = [
  { key: "bronze", name: "Đồng", min: 0, next: 1100, color: "#b45309" },
  { key: "silver", name: "Bạc", min: 1100, next: 1300, color: "#64748b" },
  { key: "gold", name: "Vàng", min: 1300, next: 1500, color: "#ca8a04" },
  { key: "platinum", name: "Bạch kim", min: 1500, next: 1700, color: "#0891b2" },
  { key: "diamond", name: "Kim cương", min: 1700, next: null, color: "#7c3aed" },
];

export function tierFor(rating: number): Tier {
  return [...TIERS].reverse().find((tier) => rating >= tier.min) ?? TIERS[0];
}

export const RESULT_TEXT: Record<MatchResult, string> = { WIN: "Chiến thắng!", LOSS: "Thua rồi", DRAW: "Hoà" };

export const seconds = (ms: number) => `${(ms / 1000).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} giây`;

/** Says why the match went the way it did: right answers first, then time on them (decideResult). */
export function decisionLine(mine: Tally, theirs: Tally, theirName: string): string {
  if (mine.correct !== theirs.correct) return `Thắng thua tính theo số câu đúng trước: ${mine.correct} so với ${theirs.correct}.`;
  if (mine.correctMs === theirs.correctMs) return `Cùng ${mine.correct} câu đúng và cùng thời gian đến từng mili-giây — hoà.`;
  const gap = seconds(Math.abs(mine.correctMs - theirs.correctMs));
  return mine.correctMs < theirs.correctMs ? `Cùng ${mine.correct} câu đúng — bạn trả lời nhanh hơn ${gap}.` : `Cùng ${mine.correct} câu đúng — ${theirName} trả lời nhanh hơn ${gap}.`;
}

/** The server's refusal, in words a learner can act on. */
export function arenaErrorText(code: string): string {
  switch (code) {
    case "NO_QUESTIONS":
      return "Chưa đủ câu hỏi cho chế độ này.";
    case "IN_MATCH":
      return "Bạn đang trong một trận khác.";
    case "BUSY":
      return "Yêu cầu trước vẫn đang xử lý. Thử lại sau giây lát.";
    case "OFFLINE":
      return "Chưa kết nối tới Arena.";
    case "TIMEOUT":
      return "Máy chủ không phản hồi. Thử lại sau giây lát.";
    case "UNAUTHENTICATED":
      return "Hãy đăng nhập lại để vào trận.";
    case "ORIGIN_NOT_ALLOWED":
      return "Trang này không được phép mở Arena.";
    case "MATCH_FAILED":
      return "Không bắt đầu được trận. Hãy thử lại.";
    default:
      return "Có lỗi xảy ra. Hãy thử lại.";
  }
}
