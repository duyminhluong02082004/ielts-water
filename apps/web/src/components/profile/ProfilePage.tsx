"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { removeAvatar, updateAccount, uploadAvatar, type Account } from "../../lib/api/authClient";
import { getProgressOverview, getProgressStreak, type ProgressOverview, type ProgressStreak } from "../../lib/api/progressClient";
import { cropAvatar } from "../../lib/profile/cropAvatar";
import { useAccount } from "../auth/AccountProvider";
import { ProductShell } from "../layout/ProductShell";
import { formatStudyTime } from "../progress/progressLabels";
import { Avatar } from "./Avatar";
import { GoalPlacementCard } from "../placement/PlacementEntry";
import { PlanBadge } from "../premium/PlanBadge";

/**
 * ACC-11 — the learner's profile: who they are (picture, name, email, since
 * when) and what they have done here. Everything about how the account
 * behaves — notifications, password, sessions, leaving — is on /settings.
 */
export function ProfilePage() {
  const { state } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (state.status === "signed-out") router.replace("/login");
  }, [state.status, router]);

  return (
    <ProductShell>
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        {state.status === "signed-in" ? <Profile account={state.account} /> : <div className="min-h-[50vh]" aria-busy="true" />}
      </main>
    </ProductShell>
  );
}

function Profile({ account }: { account: Account }) {
  const { refresh } = useAccount();
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [streak, setStreak] = useState<ProgressStreak | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getProgressOverview(), getProgressStreak(timeZone)]).then(([progress, days]) => {
      if (cancelled) return;
      if (progress.ok) setOverview(progress.data);
      if (days.ok) setStreak(days.data);
    });
    return () => {
      cancelled = true;
    };
  }, [timeZone]);

  const name = account.displayName?.trim() || account.email.split("@")[0];

  return (
    <div className="space-y-8">
      <section className="flex flex-col items-center gap-6 rounded-3xl border border-cyan-100 bg-gradient-to-b from-cyan-50/70 to-white p-6 text-center sm:flex-row sm:items-center sm:text-left">
        <AvatarEditor account={account} onChanged={refresh} />
        <div className="min-w-0">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">Hồ sơ</p>
          <h1 className="mt-1 truncate text-3xl font-black text-slate-950">{name}</h1>
          <p className="mt-1 truncate text-sm text-slate-600">{account.email}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-bold sm:justify-start">
            <span className="rounded-full bg-white px-3 py-1 text-slate-700 ring-1 ring-slate-200">Tham gia từ {formatDate(account.createdAt)}</span>
            {account.emailVerified ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800 ring-1 ring-emerald-200">Email đã xác thực</span>
            ) : (
              <Link href="/settings#security" className="rounded-full bg-amber-50 px-3 py-1 text-amber-800 ring-1 ring-amber-200 hover:underline">
                Email chưa xác thực
              </Link>
            )}
            {account.role !== "LEARNER" ? (
              <span className="rounded-full bg-cyan-50 px-3 py-1 text-cyan-800 ring-1 ring-cyan-200">{account.role === "TEACHER" ? "Giáo viên" : "Quản trị"}</span>
            ) : null}
          </div>
        </div>
      </section>

      <PlanBadge />

      <GoalPlacementCard />

      <section aria-labelledby="profile-stats">
        <div className="flex items-end justify-between gap-3">
          <h2 id="profile-stats" className="text-lg font-black text-slate-950">
            Thành tích học
          </h2>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/progress/insights" className="text-sm font-bold text-cyan-700 hover:underline">
              Phân tích lỗi sai →
            </Link>
            <Link href="/progress" className="text-sm font-bold text-cyan-700 hover:underline">
              Xem tiến độ chi tiết →
            </Link>
          </span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Chuỗi hiện tại" value={streak ? `${streak.currentStreak} ngày` : "—"} accent />
          <Stat label="Chuỗi dài nhất" value={streak ? `${streak.longestStreak} ngày` : "—"} />
          <Stat label="Thời gian học" value={overview ? formatStudyTime(overview.overall.studyTimeSeconds) : "—"} />
          <Stat label="Bài đã làm trọn" value={overview ? String(overview.overall.completedActivities) : "—"} />
        </dl>
        {overview ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            <SkillLine label="Reading" value={`${overview.skills.reading.completedLessons}/${overview.skills.reading.totalLessons} bài`} />
            <SkillLine label="Listening" value={`${overview.skills.listening.completedTests}/${overview.skills.listening.totalTests} đề`} />
            <SkillLine label="Writing" value={`${overview.skills.writing.completedTasks}/${overview.skills.writing.totalTasks} đề`} />
            <SkillLine label="Speaking" value={`${overview.skills.speaking.completedTopics}/${overview.skills.speaking.totalTopics} chủ đề`} />
          </ul>
        ) : null}
      </section>

      <DisplayNameForm account={account} onSaved={refresh} />

      <p className="text-sm text-slate-500">
        Thông báo, mật khẩu, phiên đăng nhập và xoá tài khoản nằm trong{" "}
        <Link href="/settings" className="font-bold text-cyan-700 hover:underline">
          Cài đặt
        </Link>
        .
      </p>
    </div>
  );
}

function AvatarEditor({ account, onChanged }: { account: Account; onChanged: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    let picture: Blob;
    try {
      picture = await cropAvatar(file);
    } catch {
      setBusy(false);
      setError("Không đọc được ảnh này. Hãy chọn một ảnh JPG, PNG hoặc WebP.");
      return;
    }
    const result = await uploadAvatar(picture);
    setBusy(false);
    if (!result.ok) {
      setError(
        result.reason === "network"
          ? "Không kết nối được máy chủ. Thử lại nhé."
          : result.reason === "storage"
            ? "Kho lưu ảnh đang chưa sẵn sàng."
            : "Chưa tải ảnh lên được. Thử một ảnh khác nhé.",
      );
      return;
    }
    await onChanged();
  };

  const onRemove = async () => {
    setBusy(true);
    setError(null);
    const result = await removeAvatar();
    setBusy(false);
    if (!result.ok) {
      setError("Chưa gỡ được ảnh. Thử lại nhé.");
      return;
    }
    await onChanged();
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <Avatar account={account} size={104} className="ring-4 ring-white shadow-lg" />
        {busy ? <span className="absolute inset-0 grid place-items-center rounded-full bg-white/70 text-xs font-bold text-cyan-800">Đang lưu…</span> : null}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => void onPick(event)} aria-label="Chọn ảnh đại diện" />
      <div className="flex gap-2 text-sm font-bold">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-lg bg-cyan-700 px-3 py-1.5 text-white hover:bg-cyan-800 disabled:bg-slate-300">
          {account.avatarUrl ? "Đổi ảnh" : "Thêm ảnh"}
        </button>
        {account.avatarUrl ? (
          <button type="button" disabled={busy} onClick={() => void onRemove()} className="rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100 disabled:text-slate-400">
            Gỡ ảnh
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="max-w-[14rem] text-center text-xs text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function DisplayNameForm({ account, onSaved }: { account: Account; onSaved: () => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    const trimmed = new FormData(event.currentTarget).get("displayName")?.toString().trim() ?? "";
    const result = await updateAccount({ displayName: trimmed.length > 0 ? trimmed : null });
    setSaving(false);
    if (!result.ok) {
      setError(result.failure.kind === "network" ? "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại nhé." : "Không lưu được lúc này. Bạn thử lại sau một chút nhé.");
      return;
    }
    // Re-read rather than trusting a local copy: the header shows this name too.
    await onSaved();
    setSaved(true);
  }

  return (
    <section className="rounded-2xl border border-slate-200 p-5">
      <h2 className="text-base font-black text-slate-950">Thông tin hiển thị</h2>
      <form onSubmit={onSubmit} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[16rem] flex-1">
          <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-slate-800">
            Tên hiển thị
          </label>
          <input
            id="displayName"
            type="text"
            autoComplete="name"
            name="displayName"
            maxLength={100}
            // Uncontrolled, re-seeded by `key` when the account changes — no
            // effect needed to copy the loaded name into state.
            defaultValue={account.displayName ?? ""}
            key={account.id}
            onChange={() => setSaved(false)}
            placeholder="Chưa đặt"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
          />
          <p className="mt-1.5 text-xs text-slate-500">Để trống nếu bạn muốn hiển thị bằng email.</p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="mb-6 rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {saving ? "Đang lưu…" : "Lưu"}
        </button>
      </form>
      <p aria-live="polite" className="text-sm text-slate-500">
        {saved ? "Đã lưu" : ""}
      </p>
      {error ? (
        <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-orange-200 bg-orange-50" : "border-slate-200 bg-white"}`}>
      <dt className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 text-xl font-black ${accent ? "text-orange-700" : "text-slate-950"}`}>{value}</dd>
    </div>
  );
}

function SkillLine({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
      <span className="font-bold text-slate-800">{label}</span>
      <span className="tabular-nums text-slate-600">{value}</span>
    </li>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}
