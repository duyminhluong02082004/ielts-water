"use client";

import Link from "next/link";

// A page that crashes while rendering shows this instead of a blank screen.
export default function ErrorPage({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-6 py-24 text-center">
      <h1 className="text-3xl font-extrabold text-slate-900">Có lỗi xảy ra</h1>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        Trang này chưa tải được. Dữ liệu của bạn vẫn an toàn — hãy thử tải lại, hoặc quay về trang chủ.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => unstable_retry()}
          className="rounded-lg bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800"
        >
          Thử lại
        </button>
        <Link href="/" className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}
