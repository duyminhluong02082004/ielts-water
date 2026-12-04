import Link from "next/link";
import { AppFooter } from "../layout/AppFooter";
import { AppHeader } from "../layout/AppHeader";

const LIST_PAGES: Record<string, { href: string; label: string }> = {
  READING: { href: "/reading", label: "Chọn bài Reading khác" },
  LISTENING: { href: "/listening", label: "Chọn bài Listening khác" },
  WRITING: { href: "/writing", label: "Chọn đề Writing khác" },
  SPEAKING: { href: "/speaking", label: "Chọn bài Speaking khác" },
};

/**
 * ADM-02 — what a learner sees at a direct link to a lesson an admin has hidden.
 * Friendly and specific: the lesson is paused, not broken, and their own history is untouched.
 */
export function ContentHiddenNotice({ skill }: { skill: keyof typeof LIST_PAGES }) {
  const list = LIST_PAGES[skill];
  return (
    <main className="min-h-screen bg-slate-50">
      <AppHeader />
      <section className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
        <p className="text-4xl" aria-hidden>
          🔒
        </p>
        <h1 className="mt-4 text-2xl font-black text-slate-900">Bài này đang tạm ẩn</h1>
        <p className="mt-3 text-slate-600">
          Bài này hiện chưa mở cho học viên. Bạn có thể chọn một bài khác để luyện tập. Những lần làm bài trước đây của bạn vẫn được giữ nguyên trong lịch sử.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href={list.href} className="rounded-full bg-cyan-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-cyan-800">
            {list.label}
          </Link>
          <Link href="/progress" className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:border-cyan-700">
            Xem lịch sử làm bài
          </Link>
        </div>
      </section>
      <AppFooter />
    </main>
  );
}

/** A slim bar shown to an admin who is looking at a lesson learners cannot see. */
export function AdminPreviewBanner() {
  return (
    <div role="status" className="bg-amber-100 px-4 py-1.5 text-center text-sm font-semibold text-amber-900">
      Xem trước — bài này đang ẩn với học viên. Bài làm không được nộp hay tính vào thống kê (bản nháp, nếu có, chỉ nằm trên thiết bị này).
    </div>
  );
}
